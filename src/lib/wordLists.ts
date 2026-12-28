// Small word lists for Instagram Stories. /list/<name> shows one and adds it to the learner's words.
// A new list needs only a new entry here: its Story link is linguascript.co.uk/ig/list/<name>.
export interface WordList { title: string; sub: string; language: string; words: [word: string, meaning: string, say?: string][] }

export const WORD_LISTS: Record<string, WordList> = {
  texto: { title: "5 words for a text", sub: "Text a friend tonight.", language: "fr", words: [
    ["salut", "hi"], ["ce soir", "tonight"], ["un truc", "a thing"], ["d'accord", "OK"], ["à demain", "see you tomorrow"]] },
  cafe: { title: "5 words for a café", sub: "Enough to order, and to pay.", language: "fr", words: [
    ["un café", "a coffee"], ["une carafe d'eau", "a jug of tap water"], ["s'il vous plaît", "please"], ["l'addition", "the bill"], ["merci", "thank you"]] },
  petits: { title: "5 small French words", sub: "Small, but they turn up a lot.", language: "fr", words: [
    ["avec", "with"], ["mais", "but"], ["dans", "in"], ["aussi", "also"], ["très", "very"]] },
  koohii: { title: "5 words for a café", sub: "Point, smile, say please.", language: "ja", words: [
    ["コーヒー", "coffee", "kōhī"], ["水", "water", "mizu"], ["これ", "this one", "kore"], ["ください", "please, when you ask for something", "kudasai"], ["お会計", "the bill", "okaikei"]] },
};

/** The most common words: /list/fr-10, -50, -100, -1000. Words, meanings and shares: public/lists/fr-1000.json. */
export const FREQ_LISTS: Record<string, { language: string; file: string; size: number; next?: string }> = {
  "fr-10": { language: "fr", file: "/lists/fr-1000.json", size: 10, next: "fr-50" },
  "fr-50": { language: "fr", file: "/lists/fr-1000.json", size: 50, next: "fr-100" },
  "fr-100": { language: "fr", file: "/lists/fr-1000.json", size: 100, next: "fr-1000" },
  "fr-1000": { language: "fr", file: "/lists/fr-1000.json", size: 1000 },
};
