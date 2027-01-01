// Which film to show first on /discover. Plain rules, not a black box: your level,
// what you say you like, what you save or hide, then what is popular (TMDB).
// Everything here stays on this device.
export type Level = "b" | "i" | "a";
export type Place = { name: string; logo: string | null };
export type Places = { stream: Place[]; free: Place[]; rent: Place[]; buy: Place[] };
export type Film = {
  key: string; t: string; e?: string; y?: number; k: "tv" | "movie"; l: Level | null; home?: 0 | 1; w?: string; c: string;
  from?: "known" | "trend"; id?: number; poster?: string | null; backdrop?: string | null; pop?: number; genres?: number[]; words?: string[];
  places?: Places; watchLink?: string | null; original?: string;
};

export const LANGS: Record<string, string> = { fr: "Français", ja: "日本語", en: "English", es: "Español", de: "Deutsch", it: "Italiano", pt: "Português", zh: "中文", ko: "한국어" };
export const LEVELS: Record<Level, string> = { b: "Beginner", i: "Intermediate", a: "Advanced" };
export const COUNTRIES: Record<string, string> = { GB: "UK", IE: "Ireland", US: "USA", CA: "Canada", AU: "Australia", FR: "France", DE: "Germany", ES: "Spain", IT: "Italy", BR: "Brazil", JP: "Japan", KR: "South Korea", TH: "Thailand", IN: "India" };

/** name, TMDB story types, TMDB keywords */
export const LIKES: Record<string, [string, number[], RegExp?]> = {
  funny: ["Funny", [35]],
  crime: ["Crime", [80, 9648, 53]],
  love: ["Love", [10749], /romance|love/],
  adventure: ["Adventure", [12, 28, 10759]],
  magic: ["Magic and space", [14, 878, 10765]],
  music: ["Music", [10402], /music|\b(sing(er|ing)?|songs?|band|choir|piano|violin)\b/],
  food: ["Food", [], /\b(cook(ing)?|food|restaurant|chef|caf[eé]|baking|bakery|coffee|kitchen)\b/],
  sport: ["Sport", [], /\b(sports?|football|soccer|volleyball|basketball|boxing|tennis|baseball|racing|camping)\b/],
  animals: ["Animals", [], /\b(animals?|cats?|dogs?|bears?|penguins?|birds?|pandas?|rabbits?|pigs?|fish|hamsters?|wolf|wolves|lions?)\b/],
  history: ["History", [36, 10752], /histor|period drama/],
};
/** The hobby chosen when signing up, in our film words. */
export const FROM_HOBBY: Record<string, string> = { comedy: "funny", football: "sport", fitness: "sport", cooking: "food", music: "music", history: "history", travel: "adventure" };

export const fits = (f: Film) => Object.keys(LIKES).filter((k) => {
  const [, ids, re] = LIKES[k];
  return (f.genres ?? []).some((g) => ids.includes(g)) || (!!re && (f.words ?? []).some((w) => re.test(w)));
});
export const onNow = (f: Film) => [...(f.places?.stream ?? []), ...(f.places?.free ?? [])].filter((x, i, a) => a.findIndex((y) => y.name === x.name) === i);

/** One name for each service people pay for: "Disney Plus" and "Netflix Kids" are Disney+ and Netflix.
 *  Channels you buy inside another service ("HBO Max Amazon Channel") don't count: you'd need both. */
export function service(name: string): string {
  if (/channel|premium$/i.test(name) && !/^(channel|youtube)/i.test(name)) return "";
  const known: [RegExp, string][] = [[/^netflix/i, "Netflix"], [/^disney/i, "Disney+"], [/^(amazon )?prime video/i, "Prime Video"], [/^paramount/i, "Paramount+"], [/^now tv/i, "NOW"], [/^(hbo )?max\b|^hbo max/i, "HBO Max"], [/^apple tv( ?\+| plus)?$/i, "Apple TV+"]];
  return known.find(([r]) => r.test(name))?.[1] ?? name;
}
export const isOn = (f: Film, s: string) => onNow(f).some((x) => service(x.name) === s);
/** Where each language's own films are easiest to find. */
export const HOME_LAND: Record<string, string> = { fr: "FR", ja: "JP", es: "ES", de: "DE", it: "IT", pt: "BR", ko: "KR" };

export type Signals = { likes: string[]; saved: string[]; opened: string[]; hidden: string[] };
/** What you chose counts most, then what you saved or opened, then what is popular and easy to find near you. */
export function rank(list: Film[], known: Record<string, Film>, s: Signals): Film[] {
  const score: Record<string, number> = {};
  for (const [keys, n] of [[s.saved, 2], [s.opened, 0.5], [s.hidden, -2]] as [string[], number][])
    for (const k of keys) if (known[k]) for (const x of fits(known[k])) score[x] = Math.max(-4, Math.min(4, (score[x] ?? 0) + n));
  for (const x of s.likes) score[x] = (score[x] ?? 0) + 8;
  return list.filter((f) => !s.hidden.includes(f.key))
    .map((f) => ({ f, n: fits(f).reduce((a, x) => a + (score[x] ?? 0), 0) + Math.log2(1 + (f.pop ?? 0)) + (onNow(f).length ? 1.5 : 0) }))
    .sort((a, b) => b.n - a.n).map((x) => x.f);
}
