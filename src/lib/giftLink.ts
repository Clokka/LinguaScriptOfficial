/** Pages (gifts, the demo and word lists) that carry on where they stopped after making an account. Everyone else new goes to onboarding first. */
export const isGift = (next: string | null | undefined) => /^\/(gift|demo|pro-chameleon|lists)\?/.test(next ?? "");

const LISTS: Record<string, string> = { spanish: "es", french: "fr", german: "de", italian: "it", portuguese: "pt", english: "en", chinese: "zh", japanese: "ja" };
/** Word list pages used to ask for /flashcards/common, which has no words. Old links still get the right list. */
export const realNext = (next: string, from: string | null) => {
  if (!next.startsWith("/flashcards/common")) return next;
  const lang = LISTS[(from ?? "").replace(/^words-/, "")];
  return `/lists?see=common${lang ? `&lang=${lang}` : ""}`;
};
