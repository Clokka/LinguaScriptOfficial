// The words behind /goal (src/pages/Goal.tsx): 4 questions in, one small study plan out.
// Outside links are official or free pages only. Nothing here promises a level by a date.
import type { Level } from "@/lib/filmPicks";

export type Goal = "speak" | "travel" | "test" | "study";
export type Time = "2w" | "1m" | "3m" | "any";

export const GOALS: Record<Goal, { q: string; title: string; skip: string; stages: [string, string][] }> = {
  speak: {
    q: "To speak with people", title: "speak", skip: "Long essays and rare words",
    stages: [["Say hello", "Your name, where you live, how you are."], ["Talk about you", "Make 5 sentences you’d really say. Say them out loud."], ["Ask questions", "Learn 5 questions, so you can keep a chat going."], ["Have a chat", "Talk for 2 minutes with someone you know, or record yourself."]],
  },
  travel: {
    q: "To travel", title: "travel", skip: "Verb tables",
    stages: [["Be polite", "Hello, please, thank you, sorry."], ["Eat and pay", "Order food, ask how much, ask for the bill."], ["Find your way", "Left, right, the train, and numbers up to 20."], ["Practise a day", "Say everything you’d need, from the hotel to dinner."]],
  },
  test: {
    q: "To pass a test", title: "pass a test", skip: "New apps every week",
    stages: [["See the test", "Try one old paper. Write down what was hard."], ["Learn the words", "Use the word list for your exam. Hard ones first."], ["Use the words", "Put each new word in one short sentence."], ["Practise for real", "Do old papers with a timer. Check your mistakes."]],
  },
  study: {
    q: "To study or write well", title: "study and write", skip: "Learning lists you never use",
    stages: [["Read easy things", "One short page. Save 5 words."], ["Write 3 lines", "About your day. Use the words you saved."], ["Write more", "One paragraph a day. Link your ideas: and, but, because."], ["Fix it", "Go back to an old text and make it better."]],
  },
};

export const TIMES: Record<Time, { q: string; days: number; parts: [string, string, string, string] }> = {
  "2w": { q: "2 weeks", days: 14, parts: ["Days 1 to 3", "Days 4 to 7", "Days 8 to 11", "Days 12 to 14"] },
  "1m": { q: "1 month", days: 28, parts: ["Week 1", "Week 2", "Week 3", "Week 4"] },
  "3m": { q: "3 months", days: 84, parts: ["Weeks 1 to 3", "Weeks 4 to 6", "Weeks 7 to 9", "Weeks 10 to 12"] },
  any: { q: "No date", days: 0, parts: ["First", "Then", "Next", "After that"] },
};
export const LEVEL_Q: Record<Level, string> = { b: "I’m new", i: "I can follow a little", a: "I can chat" };

export const MINUTES: Record<number, [string, string][]> = {
  5: [["3 words", "Learn them, then say them."], ["1 sentence", "Use one of the words. Out loud."]],
  10: [["5 words", "Learn them, then say them."], ["1 short clip", "Listen for your words."], ["1 sentence", "Use one of the words. Out loud."]],
  20: [["8 words", "Learn them, then say them."], ["10 minutes of a show", "Listen for your words. Subtitles are fine."], ["2 sentences", "Say them, then change one word."]],
};
export const WORDS_A_DAY: Record<number, number> = { 5: 3, 10: 5, 20: 8 };

/** One real first line per goal: [line, English]. */
export const FIRST_LINE: Record<string, Record<Goal, [string, string]>> = {
  fr: { speak: ["Salut, j’apprends le français.", "Hi, I’m learning French."], travel: ["Un café, s’il vous plaît.", "A coffee, please."], test: ["J’ai bientôt un examen.", "I have an exam soon."], study: ["Je lis un livre.", "I’m reading a book."] },
  ja: { speak: ["こんにちは。日本語を勉強しています。", "Hello. I’m studying Japanese."], travel: ["コーヒーをください。", "A coffee, please."], test: ["もうすぐ試験があります。", "I have an exam soon."], study: ["本を読んでいます。", "I’m reading a book."] },
  en: { speak: ["Hi, I’m learning English.", ""], travel: ["A coffee, please.", ""], test: ["I have an exam soon.", ""], study: ["I’m reading a book.", ""] },
  es: { speak: ["Hola, estoy aprendiendo español.", "Hi, I’m learning Spanish."], travel: ["Un café, por favor.", "A coffee, please."], test: ["Pronto tengo un examen.", "I have an exam soon."], study: ["Estoy leyendo un libro.", "I’m reading a book."] },
  de: { speak: ["Hallo, ich lerne Deutsch.", "Hi, I’m learning German."], travel: ["Einen Kaffee, bitte.", "A coffee, please."], test: ["Ich habe bald eine Prüfung.", "I have an exam soon."], study: ["Ich lese ein Buch.", "I’m reading a book."] },
  it: { speak: ["Ciao, sto imparando l’italiano.", "Hi, I’m learning Italian."], travel: ["Un caffè, per favore.", "A coffee, please."], test: ["Tra poco ho un esame.", "I have an exam soon."], study: ["Sto leggendo un libro.", "I’m reading a book."] },
  pt: { speak: ["Oi, estou aprendendo português.", "Hi, I’m learning Portuguese."], travel: ["Um café, por favor.", "A coffee, please."], test: ["Tenho uma prova em breve.", "I have an exam soon."], study: ["Estou lendo um livro.", "I’m reading a book."] },
  zh: { speak: ["你好，我在学中文。", "Hello, I’m learning Chinese."], travel: ["请给我一杯咖啡。", "A coffee, please."], test: ["我快要考试了。", "I have an exam soon."], study: ["我在看书。", "I’m reading a book."] },
  ko: { speak: ["안녕하세요, 한국어를 배우고 있어요.", "Hello, I’m learning Korean."], travel: ["커피 한 잔 주세요.", "A coffee, please."], test: ["곧 시험이 있어요.", "I have an exam soon."], study: ["책을 읽고 있어요.", "I’m reading a book."] },
};

/** Our own free word lists (public pages, no Korean list yet). */
export const WORD_LIST: Record<string, string> = { fr: "french", ja: "japanese", en: "english", es: "spanish", de: "german", it: "italian", pt: "portuguese", zh: "chinese" };

type Out = { t: string; s: string; url: string };
export const PAPERS: Record<string, Out> = {
  fr: { t: "DELF example papers", s: "Official. This is the junior version", url: "https://www.france-education-international.fr/en/node/322" },
  ja: { t: "JLPT sample questions", s: "Official, N5 to N1", url: "https://www.jlpt.jp/e/samples/forlearners.html" },
  de: { t: "Goethe practice exams", s: "Official, from the Goethe-Institut", url: "https://www.goethe.de/en/spr/prf/vor.html" },
  es: { t: "DELE exams", s: "Official, from the Instituto Cervantes", url: "https://examenes.cervantes.es/" },
  ko: { t: "TOPIK past papers", s: "Official. The site is mostly in 한국어", url: "https://www.topik.go.kr/" },
  zh: { t: "HSK test site", s: "Official, from Chinese Testing International", url: "https://www.chinesetest.cn/" },
  it: { t: "CILS exams", s: "Official, from the University of Siena", url: "https://cils.unistrasi.it/" },
  en: { t: "Cambridge practice", s: "Free activities for every level", url: "https://www.cambridgeenglish.org/learning-english/" },
};
export const READING: Record<string, Out> = {
  fr: { t: "Le français facile", s: "Free news and listening for learners, from RFI", url: "https://francaisfacile.rfi.fr/" },
  ja: { t: "NHK News Web Easy", s: "Real news in easier 日本語", url: "https://www3.nhk.or.jp/news/easy/" },
  de: { t: "DW Deutsch lernen", s: "Free lessons and news from Deutsche Welle", url: "https://www.dw.com/de/deutsch-lernen/s-2055" },
  en: { t: "Cambridge practice", s: "Free activities for every level", url: "https://www.cambridgeenglish.org/learning-english/" },
};
/** Letters come first for a new learner of these. */
export const LETTERS: Record<string, { t: string; s: string; url?: string }> = {
  ja: { t: "Learn hiragana first", s: "46 letters. Tofugu has a free guide.", url: "https://www.tofugu.com/japanese/learn-hiragana/" },
  ko: { t: "Learn 한글 first", s: "The letters. Most people start here." },
  zh: { t: "Learn pinyin first", s: "It shows you how each word sounds." },
};
/** DELF papers by level: A1, A2, B1. */
export const DELF: Record<Level, string> = { b: "322", i: "323", a: "324" };

/** How to say the lines above in our letters. */
export const HOW: Record<string, string> = {
  "こんにちは。日本語を勉強しています。": "Konnichiwa. Nihongo o benkyō shite imasu.",
  "コーヒーをください。": "Kōhī o kudasai.",
  "もうすぐ試験があります。": "Mō sugu shiken ga arimasu.",
  "本を読んでいます。": "Hon o yonde imasu.",
  "你好，我在学中文。": "Nǐ hǎo, wǒ zài xué Zhōngwén.",
  "请给我一杯咖啡。": "Qǐng gěi wǒ yì bēi kāfēi.",
  "我快要考试了。": "Wǒ kuài yào kǎoshì le.",
  "我在看书。": "Wǒ zài kàn shū.",
  "안녕하세요, 한국어를 배우고 있어요.": "Annyeonghaseyo, hangugeoreul baeugo isseoyo.",
  "커피 한 잔 주세요.": "Keopi han jan juseyo.",
  "곧 시험이 있어요.": "Got siheomi isseoyo.",
  "책을 읽고 있어요.": "Chaegeul ilgo isseoyo.",
};
