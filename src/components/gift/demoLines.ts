// The free demo behind /gift and /demo: one film line per language, three words
// to save, then the learner builds their own line out of them. Same scene for
// every language, so a new language is only a new entry here.
export interface DemoWord {
  /** On the tile, with its little word ("la lune"). */
  tile: string;
  /** In the subtitle and in the learner's saved words. */
  word: string;
  en: string;
  /** How to read it, for scripts a beginner can't read yet. */
  reading?: string;
}
export interface DemoLine {
  code: string;
  /** Written the way its own speakers write it (brand rule). */
  name: string;
  hello: string;
  /** Moon first, then "look", then "tonight". */
  words: [DemoWord, DemoWord, DemoWord];
  /** The subtitle. A number is words[n]. */
  subtitle: (string | number)[];
  subtitleEn: string;
  /** Tiles of the learner's own line, in the right order. */
  line: { text: string; word: number }[];
  say: string;
}

export const LINE_EN = "Look at the moon tonight!";

export const DEMO_LINES: DemoLine[] = [
  {
    code: "fr", name: "Français", hello: "Bonjour !",
    words: [{ tile: "la lune", word: "lune", en: "moon" }, { tile: "Regarde", word: "regarde", en: "look" }, { tile: "ce soir", word: "ce soir", en: "tonight" }],
    subtitle: [1, " ! La ", 0, " est belle ", 2, "."], subtitleEn: "Look! The moon is beautiful tonight.",
    line: [{ text: "Regarde", word: 1 }, { text: "la lune", word: 0 }, { text: "ce soir !", word: 2 }], say: "Regarde la lune ce soir !",
  },
  {
    code: "es", name: "Español", hello: "¡Hola!",
    words: [{ tile: "la luna", word: "luna", en: "moon" }, { tile: "Mira", word: "mira", en: "look" }, { tile: "esta noche", word: "esta noche", en: "tonight" }],
    subtitle: ["¡", 1, "! La ", 0, " está hermosa ", 2, "."], subtitleEn: "Look! The moon is beautiful tonight.",
    line: [{ text: "¡Mira", word: 1 }, { text: "la luna", word: 0 }, { text: "esta noche!", word: 2 }], say: "¡Mira la luna esta noche!",
  },
  {
    code: "ja", name: "日本語", hello: "こんにちは",
    words: [{ tile: "月", word: "月", en: "moon", reading: "つき · tsuki" }, { tile: "見て", word: "見て", en: "look", reading: "みて · mite" }, { tile: "今夜", word: "今夜", en: "tonight", reading: "こんや · kon’ya" }],
    subtitle: [1, "！", 2, "は", 0, "がきれい。"], subtitleEn: "Look! The moon is beautiful tonight.",
    line: [{ text: "今夜、", word: 2 }, { text: "月を", word: 0 }, { text: "見て！", word: 1 }], say: "今夜、月を見て！",
  },
  {
    code: "it", name: "Italiano", hello: "Ciao!",
    words: [{ tile: "la luna", word: "luna", en: "moon" }, { tile: "Guarda", word: "guarda", en: "look" }, { tile: "stasera", word: "stasera", en: "tonight" }],
    subtitle: [1, "! La ", 0, " è bella ", 2, "."], subtitleEn: "Look! The moon is beautiful tonight.",
    line: [{ text: "Guarda", word: 1 }, { text: "la luna", word: 0 }, { text: "stasera!", word: 2 }], say: "Guarda la luna stasera!",
  },
  {
    code: "pt", name: "Português", hello: "Olá!",
    words: [{ tile: "a lua", word: "lua", en: "moon" }, { tile: "Olha", word: "olha", en: "look" }, { tile: "hoje à noite", word: "hoje à noite", en: "tonight" }],
    subtitle: [1, "! A ", 0, " está linda ", 2, "."], subtitleEn: "Look! The moon is beautiful tonight.",
    line: [{ text: "Olha", word: 1 }, { text: "a lua", word: 0 }, { text: "hoje à noite!", word: 2 }], say: "Olha a lua hoje à noite!",
  },
];
