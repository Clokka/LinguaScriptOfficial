/**
 * How the website (linguascript.co.uk) and the phone app talk to each other
 * when the app shows the site inside a WebView. Both sides import these types,
 * so a message can't be renamed on one side and forgotten on the other.
 *
 *   site → app:  window.ReactNativeWebView.postMessage(JSON.stringify(msg))
 *   app → site:  webView.injectJavaScript("window.__lsInbox([...])")
 *
 * Plain types and constants only — safe to import anywhere.
 */
import type { DeckState } from "./review";

/** A word saved on the phone (select text → LinguaScript) waiting for the site to store it. */
export interface InboxItem {
  word: string;
  translation?: string;
  language?: string;
  context?: string;
  /** When it was saved (ms). Also its id: the site sends it back in "inbox-saved". */
  at: number;
  /** "review": an answer from the lock-screen gold widget ("I knew it" / "Not yet"), not a new word. */
  kind?: "review";
  /** With kind "review": did the learner know it? */
  correct?: boolean;
}

/** The 🦎 bubble's copy of the deck: normalised word → [deck, review due (ms, 0 = none), tapped in a video (ms, 0 = never), blue (1 = 100% known)]. */
export type BubbleDeckWords = Record<string, [DeckState, number, number, (0 | 1)?]>;

/** Messages the website sends to the app. */
export type SiteToAppMessage =
  /** The site is ready to receive saved words from the phone. */
  | { type: "inbox-ready" }
  /** These inbox words are stored; the app can delete them. */
  | { type: "inbox-saved"; ats: number[] }
  /** The learner's languages (the select-text card uses them). */
  | { type: "langs"; learning: string; native: string }
  /** The deck for the 🦎 bubble. */
  | { type: "deck"; language: string; native: string; words: BubbleDeckWords; common?: string[]; meanings?: Record<string, string> }
  /** Turn the 🦎 bubble on/off (Android). */
  | { type: "bubble"; on: boolean; style: "text" | "common" }
  /** Tap subtitle words in YouTube (and other video apps) on/off — no bubble (Android, SubtitleTapService). */
  | { type: "subtitles"; on: boolean; /** No subtitles in the video? Also read Live Caption / other caption boxes on screen. */ anywhere?: boolean }
  /** Gold review word on the lock screen on/off (Android). */
  | { type: "gold"; on: boolean }
  /** Ask Android to pin a LinguaScript widget: the deck widget, or kind "gold" = the ✨ gold-word widget. */
  | { type: "widget"; kind?: "deck" | "gold" }
  /** Save a file (the app ignores web downloads): the app opens the share box and answers with the event "ls:file" {ok}. */
  | { type: "save-file"; name: string; text: string; mime: string }
  /** Ask Android to add the LinguaScript button to quick settings (swipe down) so the 🦎 bubble can be brought back (Android 13+). */
  | { type: "tile" }
  /** Sent by the app's injected script with the site's login, so the app can register for push. */
  | { type: "session"; userId: string; accessToken: string };

/** The function the site puts on window for the app to call with inbox words. */
export const SITE_INBOX_FN = "__lsInbox";

/** Files the app keeps in its documents folder (Android native code reads them too). */
export const APP_FILES = {
  inbox: "ls-inbox.json",
  config: "ls-config.json",
  deck: "ls-deck.json",
} as const;

/** Deep links. */
export const LINKS = {
  scheme: "linguascript",
  bubbleScheme: "linguascriptbubble",
  authCallback: "linguascript://auth-callback",
} as const;

/** Added to the WebView user agent, so the site knows it runs inside the app. */
export const APP_USER_AGENT_TAG = "LinguaScriptApp";

/**
 * Which phone features the installed app has. The website is live and always new, but the app
 * on someone's phone can be old — then the bubble / tile buttons did nothing at all. The app adds
 * "LSNative/<level>" to its user agent; the site compares it with what a button needs.
 *   3 = 🦎 bubble, quick-settings tile, widgets, gold lock-screen word, YouTube subtitle taps.
 * Raise it (and the site's checks) whenever new native code is added.
 */
export const APP_NATIVE_LEVEL = 3;

/** The native level of the app this page runs in (0 = an old app, or not in the app). */
export function appNativeLevel(userAgent: string): number {
  const m = /LSNative\/(\d+)/.exec(userAgent || "");
  return m ? Number(m[1]) : 0;
}

/** Parse a WebView message safely; null when it isn't one of ours. */
export function parseSiteMessage(raw: string): SiteToAppMessage | null {
  try {
    const msg = JSON.parse(raw);
    return msg && typeof msg.type === "string" ? (msg as SiteToAppMessage) : null;
  } catch {
    return null;
  }
}
