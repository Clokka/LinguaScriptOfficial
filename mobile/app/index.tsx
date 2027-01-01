import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Image, StyleSheet, BackHandler, Platform, AppState } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { onPendingLink, takePendingLink } from '@/lib/pendingLink';
import * as Application from 'expo-application';
import { APP_NATIVE_LEVEL, PHONE_GOOGLE_CALLBACK, isPhoneGoogleState, readPhoneGoogleReturn } from '@linguascript/core';
import { createClient } from '@supabase/supabase-js';
import { ensurePermissions, registerForPushAsync } from '@/native/notifications';

const APP_URL = 'https://linguascript.co.uk';
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// The website keeps its Supabase session in localStorage. Send its access token
// to native so the push token is saved as that user — device_tokens RLS only
// lets a signed-in user save their own row. Only the access token is used
// natively: refreshing the site's session from here too would rotate its
// refresh token and could log the website out. Polls because the site is a
// SPA: logging in there doesn't trigger a new page load, and the site's own
// refreshes give us a fresh access token.
const INJECT_SESSION_JS = `
(function() {
  if (window.__lsSessionPoll) return true;
  var lastSent = null;
  function check() {
    try {
      var raw = localStorage.getItem('sb-wxlvxkeqhdlknthmliql-auth-token');
      if (!raw) return;
      var parsed = JSON.parse(raw);
      var refresh = parsed && parsed.refresh_token;
      if (!refresh || refresh === lastSent) return;
      lastSent = refresh;
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'session',
        userId: parsed.user && parsed.user.id,
        accessToken: parsed.access_token,
      }));
    } catch (e) {}
  }
  check();
  window.__lsSessionPoll = setInterval(check, 5000);
  true;
})();
`;

// Supabase's ?code=… / #access_token=… from a Google sign-in redirect, or null
// for any other link. Handles "linguascript://auth-callback" and the
// "linguascript:///auth-callback" form.
function authCallbackParams(url: string): string | null {
  const m = url.match(/^linguascript:\/\/\/?auth-callback\/?(.*)$/);
  return m ? m[1] : null;
}

// https://linguascript.co.uk/gift/X style links open that page in the app.
// A Google sign-in redirect that arrives when the app was closed in the
// meantime (Android can kill it behind the Chrome tab) is handed to the site,
// whose Supabase client finishes the sign-in from the URL.
function siteUrlFromLink(url: string | null): string | null {
  if (!url) return null;
  const auth = authCallbackParams(url);
  if (auth !== null) return `${APP_URL}/auth`; // A cold/stale return has no pending state: retry safely.
  // linguascript://open/flashcards — the home-screen widget and the gold-word card.
  const open = url.match(/^linguascript:\/\/\/?open\/?(.*)$/);
  if (open) return `${APP_URL}/${open[1]}`;
  return url.startsWith(APP_URL) ? url : null;
}

// The logo: green chameleon on the left, white Lingua, green Script. Never an emoji.
const LOGO = require('../assets/images/logo-lockup.png');

// "Select text → LinguaScript" (plugins/withProcessText.js) queues words here;
// the site saves them (src/components/AppInbox.tsx). ls-config.json tells the
// native card which languages you learn / speak.
const INBOX = `${FileSystem.documentDirectory}ls-inbox.json`;
const CONFIG = `${FileSystem.documentDirectory}ls-config.json`;
const DECK = `${FileSystem.documentDirectory}ls-deck.json`;

const LAST_TAP = `${FileSystem.documentDirectory}ls-last-notification-tap.txt`;

/**
 * Where a push / reminder notification takes you when tapped. Every
 * notification must lead somewhere clear: a sender can set data.url
 * ("/flashcards?deck=gold&word=maison"), otherwise the kind decides.
 */
function notificationPath(data: Record<string, unknown> | undefined): string {
  const url = typeof data?.url === 'string' ? data.url : '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  switch (data?.kind) {
    case 'flashcards-due': return '/flashcards?deck=gold';
    case 'gold-word': {
      const w = typeof data.word === 'string' ? data.word : '';
      return w ? `/flashcards?deck=gold&word=${encodeURIComponent(w)}` : '/flashcards?deck=gold';
    }
    case 'friend-activity': return '/friends';
    case 'daily-goal':
    case 'daily-reminder': return '/browse';
    default: return '/';
  }
}

async function readInbox(): Promise<{ at: number }[]> {
  try {
    const info = await FileSystem.getInfoAsync(INBOX);
    if (!info.exists) return [];
    const list = JSON.parse(await FileSystem.readAsStringAsync(INBOX));
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

async function removeFromInbox(ats: number[]) {
  const keep = (await readInbox()).filter((i) => !ats.includes(i.at));
  try { await FileSystem.writeAsStringAsync(INBOX, JSON.stringify(keep)); } catch {}
}

export default function AppScreen() {
  const webRef = useRef<WebView>(null);
  const canGoBack = useRef(false);
  const [startUrl, setStartUrl] = useState<string | null>(null);

  const goTo = useCallback((url: string) => {
    webRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(url)}; true;`);
  }, []);

  /** Hand any words saved from other apps to the site (it puts them in the red deck). */
  const flushInbox = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    const items = await readInbox();
    if (!items.length) return;
    webRef.current?.injectJavaScript(`window.__lsInbox && window.__lsInbox(${JSON.stringify(items)}); true;`);
  }, []);

  // Coming back to the app after saving words elsewhere.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') flushInbox(); });
    return () => sub.remove();
  }, [flushInbox]);

  useEffect(() => {
    // A widget tap that started the app: app/+native-intent.tsx kept us on this
    // screen and stored the link; otherwise ask Android which link opened us.
    const first = takePendingLink();
    if (first) setStartUrl(siteUrlFromLink(first) ?? APP_URL);
    else Linking.getInitialURL().then((url) => setStartUrl(siteUrlFromLink(url) ?? APP_URL)).catch(() => setStartUrl(APP_URL));
    let last = '';
    const open = (url: string) => {
      // While the app is open, signInWithGoogle handles the sign-in redirect.
      if (authCallbackParams(url) !== null) return;
      const site = siteUrlFromLink(url);
      if (!site || (url === last)) return;
      last = url;
      setTimeout(() => { if (last === url) last = ''; }, 1500);
      goTo(site);
    };
    const sub = Linking.addEventListener('url', ({ url }) => open(url));
    // Widget tap while the app is already running.
    const off = onPendingLink((url) => { takePendingLink(); open(url); });
    return () => { sub.remove(); off(); };
  }, [goTo]);

  // Ask for notification permission on first open, like most apps, rather
  // than waiting until the site's session is detected. The push token itself
  // is saved once we know who is signed in (onMessage below).
  useEffect(() => {
    ensurePermissions();
  }, []);

  // Android back button goes back a page in the site instead of closing the app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current) return false;
      webRef.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, []);

  // Push notification taps → open the matching page. Works when the app is
  // open, in the background, AND when the tap starts a closed app.
  useEffect(() => {
    const handle = async (response: Notifications.NotificationResponse | null, coldStart: boolean) => {
      if (!response) return;
      const req = response.notification.request;
      // Android remembers the last tap forever — only act on each tap once.
      const tapId = `${req.identifier}@${response.notification.date}`;
      try {
        const info = await FileSystem.getInfoAsync(LAST_TAP);
        if (info.exists && (await FileSystem.readAsStringAsync(LAST_TAP)) === tapId) return;
        await FileSystem.writeAsStringAsync(LAST_TAP, tapId);
      } catch { /* can't remember: still open the page */ }
      const url = `${APP_URL}${notificationPath(req.content.data as Record<string, unknown>)}`;
      // Cold start: the WebView may not be ready yet, so wait a moment.
      if (coldStart) setTimeout(() => goTo(url), 1200);
      else goTo(url);
    };
    Notifications.getLastNotificationResponseAsync().then((r) => handle(r, true)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => { void handle(r, false); });
    return () => sub.remove();
  }, [goTo]);

  // Google refuses embedded WebViews. Use the SAME branded GIS page in the
  // system browser, then consume a one-use hash only for this pending attempt.
  const googlePending = useRef(false);
  const signInWithGoogle = useCallback(async (state: string) => {
    if (!isPhoneGoogleState(state) || googlePending.current) return;
    googlePending.current = true;
    let delivered = false;
    const deliver = (url: string) => {
      // Original flow: GIS button returns token_hash via phoneGoogleReturn().
      const hash = readPhoneGoogleReturn(url, state);
      if (hash && !delivered) {
        delivered = true;
        const detail = JSON.stringify({ tokenHash: hash, state });
        webRef.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('ls:phone-google-return',{detail:${detail}}));true;`);
        return true;
      }
      // OAuth redirect flow: finishSignIn encodes access+refresh tokens directly.
      // linguascript://auth-callback#state=<state>&access_token=...&refresh_token=...
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'linguascript:' || parsed.hostname !== 'auth-callback') return false;
        const params = new URLSearchParams(parsed.hash.slice(1));
        const urlState = params.get('state');
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');
        if (!accessToken || !refreshToken || urlState !== state || delivered) return false;
        delivered = true;
        const detail = JSON.stringify({ accessToken, refreshToken, state });
        webRef.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('ls:phone-google-session',{detail:${detail}}));true;`);
        return true;
      } catch { return false; }
    };
    // Android may deliver the deep link before the browser promise resolves.
    const subscription = Linking.addEventListener('url', ({ url }) => { deliver(url); });
    try {
      const result = await WebBrowser.openAuthSessionAsync(`${APP_URL}/auth?phone=${state}`, PHONE_GOOGLE_CALLBACK);
      if (result.type === 'success' && !deliver(result.url) && !delivered) throw new Error('Sign-in return did not match this attempt');
      if (!delivered) {
        webRef.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('ls:phone-google-failed'));true;`);
      }
    } catch {
      if (!delivered) webRef.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('ls:phone-google-failed'));true;`);
    } finally { subscription.remove(); googlePending.current = false; }
  }, [goTo]);

  const onShouldStartLoadWithRequest = useCallback((req: WebViewNavigation) => {
    if (req.url.startsWith(`${SUPABASE_URL}/auth/v1/authorize`) && req.url.includes('provider=google')) {
      // Never fall back to the old provider-address consent screen.
      goTo(`${APP_URL}/auth`);
      return false;
    }
    return true;
  }, [goTo]);

  if (!startUrl) {
    return <View style={styles.loading}><Image source={LOGO} style={styles.brand} accessibilityLabel="LinguaScript" /></View>;
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <WebView
        ref={webRef}
        source={{ uri: startUrl }}
        // Select text in the app → Copy · Paste · Translate · Add to LinguaScript
        // (plugins/withWebViewMenu.js keeps Android's menu and adds this item).
        menuItems={Platform.OS === 'android' ? [{ label: 'Add to LinguaScript', key: 'ls-save' }] : undefined}
        onCustomMenuSelection={(e) => {
          const text = String(e.nativeEvent.selectedText || '').trim();
          if (e.nativeEvent.key !== 'ls-save' || !text) return;
          webRef.current?.injectJavaScript(`window.__lsSaveText && window.__lsSaveText(${JSON.stringify(text)}); true;`);
        }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        allowsInlineMediaPlayback
        allowsBackForwardNavigationGestures
        mediaPlaybackRequiresUserAction={false}
        onLoadEnd={() => webRef.current?.injectJavaScript(INJECT_SESSION_JS)}
        onNavigationStateChange={(nav) => { canGoBack.current = nav.canGoBack; }}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onMessage={(e) => {
          // Phone buttons (bubble, tile, widgets) open linguascriptbubble:// links. If one fails,
          // tell the page instead of doing nothing, so the learner sees why.
          const openBubbleLink = (url: string) =>
            Linking.openURL(url).catch((err) => {
              const detail = JSON.stringify({ url, error: String(err?.message || err) });
              webRef.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('ls:app-link-failed',{detail:${detail}}));true;`);
            });
          try {
            const msg = JSON.parse(e.nativeEvent.data);
            if (msg.type === 'google-signin' && e.nativeEvent.url.startsWith(`${APP_URL}/`) && isPhoneGoogleState(msg.state)) {
              void signInWithGoogle(msg.state);
              return;
            }
            // A file from the site (Export words): write it, then let the person pick where it goes.
            if (msg.type === 'save-file' && e.nativeEvent.url.startsWith(`${APP_URL}/`) && typeof msg.text === 'string') {
              const file = `${FileSystem.cacheDirectory}${String(msg.name || 'linguascript.txt').replace(/[^\w.-]+/g, '-').slice(0, 80)}`;
              const tell = (ok: boolean) => webRef.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('ls:file',{detail:{ok:${ok}}}));true;`);
              FileSystem.writeAsStringAsync(file, msg.text)
                .then(() => { tell(true); return Sharing.shareAsync(file, { mimeType: String(msg.mime || 'text/plain'), dialogTitle: 'Save or open your words' }); })
                .catch(() => tell(false));
              return;
            }
            if (msg.type === 'inbox-ready') { flushInbox(); return; }
            if (msg.type === 'inbox-saved' && Array.isArray(msg.ats)) { removeFromInbox(msg.ats); return; }
            // The 🦎 bubble (plugins/withWordBubble.js): its copy of the deck, and on/off.
            if (msg.type === 'deck' && msg.words) {
              FileSystem.writeAsStringAsync(DECK, JSON.stringify({ language: msg.language, native: msg.native, words: msg.words, common: msg.common || [], meanings: msg.meanings || {} })).catch(() => {});
              return;
            }
            if (msg.type === 'bubble' && Platform.OS === 'android') {
              const style = msg.style === 'common' ? msg.style : 'text';
              openBubbleLink(`linguascriptbubble://${msg.on ? 'start' : 'stop'}?style=${style}`);
              return;
            }
            // Tap subtitle words in YouTube, no bubble (plugins/word-bubble/SubtitleTapService.kt).
            if (msg.type === 'subtitles' && Platform.OS === 'android') {
              openBubbleLink(`linguascriptbubble://subtitles?on=${msg.on ? 1 : 0}&anywhere=${msg.anywhere ? 1 : 0}`);
              return;
            }
            // Gold word on the lock screen, and "add the widget" (plugins/word-bubble/GoldWords.kt, DeckWidget.kt).
            if (msg.type === 'gold' && Platform.OS === 'android') {
              openBubbleLink(`linguascriptbubble://gold?on=${msg.on ? 1 : 0}`);
              return;
            }
            if (msg.type === 'tile' && Platform.OS === 'android') {
              openBubbleLink('linguascriptbubble://tile');
              return;
            }
            if (msg.type === 'widget' && Platform.OS === 'android') {
              openBubbleLink(`linguascriptbubble://widget${msg.kind === 'gold' ? '?kind=gold' : ''}`);
              return;
            }
            if (msg.type === 'langs') {
              FileSystem.writeAsStringAsync(CONFIG, JSON.stringify({ learning: msg.learning || '', native: msg.native || '' })).catch(() => {});
              return;
            }
            if (msg.type === 'session' && msg.userId && msg.accessToken) {
              const webClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
                auth: { persistSession: false, autoRefreshToken: false },
                global: { headers: { Authorization: `Bearer ${msg.accessToken}` } },
              });
              registerForPushAsync(msg.userId, webClient);
            }
          } catch (_) {}
        }}
        renderLoading={() => (
          <View style={styles.loading}><Image source={LOGO} style={styles.brand} accessibilityLabel="LinguaScript" /></View>
        )}
        startInLoadingState
        // User agent hint so the site knows it's inside the app, which version, and which
        // phone features this build has (LSNative level, packages/core/src/bridge.ts).
        applicationNameForUserAgent={`LinguaScriptApp/${Application.nativeApplicationVersion ?? '1.0'} LSNative/${APP_NATIVE_LEVEL}`}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: '#0b1215' },
  webview: { flex: 1, backgroundColor: '#0b1215' },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b1215' },
  brand: { width: 260, height: 36, resizeMode: 'contain' },
});
