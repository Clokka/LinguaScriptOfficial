// Stored word audio: one clip per word, made when the word is saved (see
// docs/sql/word-audio.sql and supabase/functions/word-audio). The app plays the
// stored clip when there is one; otherwise the caller falls back to the phone voice.
import { supabase } from "@/integrations/supabase/client";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

// word_audio is newer than the generated types, so it is reached through a loose client.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loose = supabase as unknown as { from: (table: string) => any };

const keyOf = (lang: string, word: string) => `${lang.toLowerCase()}:${word.trim().toLowerCase()}`;
const publicUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/word-audio/${path}`;

/** Looked-up answers for this session (a word is looked up once, not on every tap). */
const found = new Map<string, Promise<string | null>>();
/** Words we already asked the server to make a clip for, so a failure is not retried on every tap. */
const asked = new Set<string>();

async function lookup(lang: string, word: string): Promise<string | null> {
  const { data } = await loose
    .from("word_audio")
    .select("storage_path")
    .eq("language", lang.toLowerCase())
    .eq("word_key", word.trim().toLowerCase())
    .maybeSingle();
  return data?.storage_path ? publicUrl(data.storage_path as string) : null;
}

/**
 * The stored clip for a word, or null. With `makeIfMissing`, a signed-in learner's
 * saved word that has no clip yet gets one made now, in the background, for next time.
 */
export async function getWordAudioUrl(lang: string, word: string, makeIfMissing = false): Promise<string | null> {
  const key = keyOf(lang, word);
  let pending = found.get(key);
  if (!pending) {
    pending = lookup(lang, word).catch(() => null);
    found.set(key, pending);
  }
  const url = await pending;
  if (url || !makeIfMissing || asked.has(key)) return url;

  asked.add(key);
  const { data, error } = await supabase.functions.invoke("word-audio", {
    body: { language: lang.toLowerCase(), word },
  });
  if (error || !data?.url) return null;
  found.set(key, Promise.resolve(data.url as string));
  return data.url as string;
}

/**
 * How long a tap waits for the stored clip before the phone voice takes over.
 * A clip that is already known (or arrives in this time) plays instead; after
 * that the phone voice speaks at once and the clip is only kept for next time.
 */
const STORED_WAIT_MS = 250;

/**
 * Plays the stored clip if it is ready within STORED_WAIT_MS. Returns false when
 * there is none in time (or it could not play), so the caller uses the phone voice
 * right away instead of waiting on the server.
 */
export async function playStoredWordAudio(lang: string, word: string): Promise<boolean> {
  const lookup = getWordAudioUrl(lang, word);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const url = await Promise.race([
    lookup,
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), STORED_WAIT_MS); }),
  ]);
  clearTimeout(timer);
  if (!url) {
    // Not ready in time: make a clip for next time once the lookup settles, never blocking the tap.
    void lookup.then((found) => { if (!found) void getWordAudioUrl(lang, word, true); });
    return false;
  }
  try {
    await new Audio(url).play();
    return true;
  } catch {
    return false;
  }
}
