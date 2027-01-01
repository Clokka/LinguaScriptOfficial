// The word lists on /lists: by level (real published CEFR lists) and the most used words.
// Made by scripts/build-dictionary.py: levels from Rowan's sheet, meanings from Wiktionary, base forms only.
// Never invent a word or a level here.
// LICENCE: the Français, Español and Italiano level lists are for non-commercial use only. Swap them or buy a
// licence before LinguaScript charges anyone.
import { supabase } from "@/integrations/supabase/client";
import { topWords } from "@/lib/filmCoverage";
import { saveGuestWord } from "@/lib/guestWords";
import { getLanguageLabel } from "@/lib/languages";
import { isPlaceholderMeaning, translateWord } from "@/lib/browserTranslate";
import { PACKS, instantMeaning, loadPack } from "@/lib/instantDict";
import { normalizeToken } from "@/lib/vocab";

/** r: how to read it, for Japanese words with kanji. */
export interface ListWord { n: number; w: string; m: string; r?: string }
// N5 to N1 are the Japanese test (JLPT) levels, easiest first. Japanese has no CEFR lists.
export const LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2", "n5", "n4", "n3", "n2", "n1"] as const;
export type ListId = "common" | (typeof LEVELS)[number];

const files = import.meta.glob("../data/lists/*.json", { import: "default" });
const path = (lang: string, id: ListId) => `../data/lists/${lang}-${id}.json`;
const COMMON = ["fr", "en", "es", "it", "de", "pt", "ja", "zh"];

/** How many words each level has, so the first page doesn't load them all. Printed by the build script. */
export const SIZES: Record<string, number[]> = { fr: [1186, 644, 1624, 4657, 2622, 1862], es: [1759, 1863, 1344, 784, 564, 0], it: [954, 988, 963, 999, 954, 128], en: [1044, 1230, 2125, 2381, 898, 866], ja: [0, 0, 0, 0, 0, 0, 667, 632, 1622, 1738, 2999] };
export const levelsOf = (lang: string) => LEVELS.filter((l) => path(lang, l) in files);
export const hasCommon = (lang: string) => COMMON.includes(lang);
export const listsOf = (lang: string): ListId[] => [...(hasCommon(lang) ? ["common" as const] : []), ...levelsOf(lang)];
export const listName = (id: ListId) => (id === "common" ? "Most used" : id.toUpperCase());

const SOURCES: Record<string, string> = {
  "fr-level": "FLELex and Beacco, UCLouvain, CC BY-NC-SA 4.0", "fr-common": "Lexique 3.83, lexique.org, CC BY-SA 4.0",
  "en-level": "CEFR-J Wordlist 1.5, Yukio Tono, and Octanove Vocabulary Profile 1.0, CC BY-SA 4.0",
  "es-level": "ELELex, UCLouvain, CC BY-NC-SA 4.0", "it-level": "Kelly list, CC BY-NC-SA 2.0",
  "ja-level": "Jonathan Waller’s JLPT lists, tanos.co.uk, CC BY. The test has no official word list", "ja-common": "wordfreq, Robyn Speer, CC BY-SA 4.0",
};
export const sourceOf = (lang: string, id: ListId) => SOURCES[`${lang}-${id === "common" ? "common" : "level"}`] ?? "FrequencyWords, Hermit Dave, CC BY-SA 4.0";

// Film words include swearing. The list people learn from doesn't.
const RUDE = new Set("putain merde connard salope pute fuck fucking shit bullshit bitch dick asshole ass whore bastard sex crap puta puto mierda joder coño cabrón polla cazzo merda puttana stronzo troia culo scheiße scheisse fick ficken hure arsch arschloch foder caralho porra".split(" "));

/** Where the meanings come from, shown under every list. */
export const meaningsFrom = (lang: string) => (lang === "ja" ? "JMdict, EDRDG, CC BY-SA 4.0" : "Wiktionary, CC BY-SA 4.0");

export async function loadList(lang: string, id: ListId): Promise<ListWord[]> {
  const load = files[path(lang, id)];
  if (load) return ((await load()) as [string, string, string?][]).map(([w, m, r], i) => ({ n: i + 1, w, m, r }));
  if (id !== "common") return [];
  return (await topWords(lang, 3000)).filter((x) => !RUDE.has(x.w.toLowerCase()) && !(lang === "en" && x.w.length === 1 && !/[ai]/i.test(x.w))).map((x, i) => ({ n: i + 1, w: x.w, m: x.m ?? "" }));
}

const KEY = (lang: string) => `ls.words.from.${lang}`;
/** The list new words come from. */
export function chosenList(lang: string): ListId {
  try { const v = localStorage.getItem(KEY(lang)) as ListId; if (listsOf(lang).includes(v)) return v; } catch { /* private window */ }
  return "common";
}
export const chooseList = (lang: string, id: ListId) => { try { localStorage.setItem(KEY(lang), id); } catch { /* private window */ } };

let native: { user: string; lang: string } | null = null;
async function nativeOf(user: string | undefined) {
  if (!user) return (navigator.language || "en").slice(0, 2).toLowerCase();
  if (native?.user === user) return native.lang;
  const { data } = await supabase.from("profiles").select("native_language").eq("user_id", user).maybeSingle();
  native = { user, lang: data?.native_language || "en" };
  return native.lang;
}
/** The meaning, looked up when the list has none. "" if it can't be found right now. */
export async function meaningOf(x: ListWord, lang: string, user?: string): Promise<string> {
  const to = await nativeOf(user);
  if (x.m && to === "en") return x.m; // the lists are in English
  if (to === lang) return x.m;
  const at = `${lang}-${to}`;
  if (PACKS.has(at)) { await loadPack(lang, to); const m = instantMeaning(x.w, lang, to); if (m) return m; }
  try {
    const t = await Promise.race([
      translateWord((body) => supabase.functions.invoke("translate-word", { body }), x.w, "", lang, to, { from: getLanguageLabel(lang), to: getLanguageLabel(to) }),
      new Promise<null>((r) => setTimeout(() => r(null), 6000)),
    ]);
    if (t && !isPlaceholderMeaning(t.translation, x.w)) return t.translation;
  } catch { /* the list's own meaning, or none */ }
  return x.m;
}

/** Saves words as new (red), each with a meaning. Words already saved stay as they are. */
export async function saveWords(words: ListWord[], lang: string, user?: string): Promise<boolean> {
  const full = await Promise.all(words.map(async (x) => ({ word: x.w, translation: await meaningOf(x, lang, user), pronunciation: x.r ?? "" })));
  if (!user) { full.forEach((x) => saveGuestWord({ ...x, ipa: "", context: "", language: lang })); return true; }
  const { error } = await supabase.from("saved_words").upsert(full.map((x) => ({ ...x, user_id: user, language: lang, ipa: "", context: "", state: "red" })) as any,
    { onConflict: "user_id,word,language", ignoreDuplicates: true });
  return !error;
}

const NEXT = "ls.learn"; // the words a list just sent to the flashcards
export const sendToCards = (words: string[]) => { try { sessionStorage.setItem(NEXT, JSON.stringify(words)); } catch { /* private window */ } };
export const takeForCards = (): Set<string> => {
  try { const v = JSON.parse(sessionStorage.getItem(NEXT) || "[]") as string[]; sessionStorage.removeItem(NEXT); return new Set(v.map(normalizeToken)); } catch { return new Set(); }
};
