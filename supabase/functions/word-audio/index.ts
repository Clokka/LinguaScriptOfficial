// Word audio: one spoken clip per word (Google Cloud Text-to-Speech), stored once
// in the word-audio bucket and recorded in public.word_audio.
//
// Two ways in:
//  1. The database trigger on saved_words (header x-word-audio-secret), for every new save.
//  2. The app, when a signed-in learner hears a word that has no clip yet. The
//     learner's login must be sent, and the word must be one they have saved.
// verify_jwt is off in supabase/config.toml because the trigger has no login;
// the two checks above are what keep strangers from spending the TTS budget.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-word-audio-secret',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const TRIGGER_SECRET = Deno.env.get('WORD_AUDIO_SECRET') ?? '';
const TTS_KEY = Deno.env.get('GOOGLE_TTS_API_KEY') ?? '';

const svc = createClient(SUPABASE_URL, SERVICE_KEY);

// Our language codes → the voice language Google uses. Keep in step with TTS_VOICE_MAP in src/contexts/LanguageContext.tsx.
const TTS_TAG: Record<string, string> = {
  fr: 'fr-FR', es: 'es-ES', de: 'de-DE', it: 'it-IT', pt: 'pt-PT', pt_br: 'pt-BR',
  zh: 'cmn-CN', ja: 'ja-JP', ko: 'ko-KR', ar: 'ar-XA', hi: 'hi-IN', th: 'th-TH',
  ru: 'ru-RU', tr: 'tr-TR', nl: 'nl-NL', pl: 'pl-PL', sv: 'sv-SE', en: 'en-GB',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const publicUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/word-audio/${path}`;

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The learner's user id from their login, or null. */
async function userIdFrom(req: Request): Promise<string | null> {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: ANON_KEY } });
  if (!res.ok) return null;
  const user = await res.json();
  return typeof user?.id === 'string' ? user.id : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  let body: { language?: unknown; word?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  const language = String(body.language ?? '').toLowerCase().trim();
  const word = String(body.word ?? '').trim();
  const key = word.toLowerCase();
  if (!TTS_TAG[language]) return json({ error: 'unsupported language' }, 400);
  if (!word || word.length > 80) return json({ error: 'bad word' }, 400);

  const fromTrigger = !!TRIGGER_SECRET && req.headers.get('x-word-audio-secret') === TRIGGER_SECRET;
  if (!fromTrigger) {
    const userId = await userIdFrom(req);
    if (!userId) return json({ error: 'sign in first' }, 401);
    const { data: saved } = await svc
      .from('saved_words')
      .select('id')
      .eq('user_id', userId)
      .eq('language', language)
      .ilike('word', word)
      .limit(1)
      .maybeSingle();
    if (!saved) return json({ error: 'word not saved' }, 403);
  }

  // Already made for someone (the same word is never paid for twice).
  const { data: existing } = await svc
    .from('word_audio')
    .select('storage_path')
    .eq('language', language)
    .eq('word_key', key)
    .maybeSingle();
  if (existing?.storage_path) return json({ url: publicUrl(existing.storage_path) });

  if (!TTS_KEY) return json({ error: 'text-to-speech not configured' }, 500);

  const tts = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${TTS_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text: word },
      voice: { languageCode: TTS_TAG[language] },
      audioConfig: { audioEncoding: 'MP3', speakingRate: 0.92 },
    }),
  });
  if (!tts.ok) return json({ error: 'text-to-speech failed', status: tts.status }, 502);
  const { audioContent } = (await tts.json()) as { audioContent?: string };
  if (!audioContent) return json({ error: 'no audio returned' }, 502);

  const bytes = Uint8Array.from(atob(audioContent), (c) => c.charCodeAt(0));
  const path = `${language}/${await sha256Hex(`${language}:${key}`)}.mp3`;

  const upload = await svc.storage.from('word-audio').upload(path, bytes, { contentType: 'audio/mpeg', upsert: true });
  if (upload.error) return json({ error: 'upload failed' }, 500);

  const { error } = await svc
    .from('word_audio')
    .upsert({ language, word_key: key, storage_path: path }, { onConflict: 'language,word_key' });
  if (error) return json({ error: 'save failed' }, 500);

  return json({ url: publicUrl(path), created: true });
});
