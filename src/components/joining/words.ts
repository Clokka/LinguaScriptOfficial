// What the new joining flows say, per language. A new language is a new entry here.
// The chameleon's lines are [what he says, English]. Words are [word, English, reading?].
// Spanish and Japanese still need a native speaker's check (28 Dec 2026).
export type Pair = [string, string];
export type Word = [string, string, string?];
export type GoalId = "speak" | "travel" | "test" | "study" | "own";
export interface GoalWords { say: Pair; en: string; line: [Word, Word, Word]; five: Word[] }
export interface Lang {
  name: string; en: string; exam: string;
  /** The café line for "try first": before, the word, after. */
  try: { before: string; word: Word; after: string; again: [string, string, string]; wrong: [string, string] };
  bubble: Record<"hi" | "yum" | "right" | "there" | "notYet" | "nice" | "all" | "go" | "keep" | "howMany" | "suits" | "many" | "back" | "ahYes" | "yes", Pair>;
  slider: string[];
  places: [before: string, word: Word, after: string][];
  house: Word; forgot: [string, string];
  goals: Record<Exclude<GoalId, "own">, GoalWords>; tell: Pair;
}

export const LANGS: Record<string, Lang> = {
  fr: {
    name: "Français", en: "French", exam: "DELF",
    try: { before: "Je voudrais un ", word: ["café", "coffee"], after: ".", again: ["Un ", "café", ", s’il vous plaît."], wrong: ["train", "night"] },
    bubble: { hi: ["salut !", "hi!"], yum: ["miam.", "yum."], right: ["c’est ça.", "that’s it."], there: ["voilà.", "there it is."], notYet: ["pas encore.", "not yet."], nice: ["c’est joli.", "that’s nice."], all: ["c’est tout.", "that’s all."], go: ["c’est parti !", "let’s go!"], keep: ["je les garde.", "I’ll look after them."], howMany: ["combien ?", "how many?"], suits: ["ça me va.", "that suits me."], many: ["tout ça ?", "all that?"], back: ["te revoilà.", "you’re back."], ahYes: ["ah oui.", "oh yes."], yes: ["oui ?", "yes?"] },
    slider: ["Je ", "voudrais ", "un ", "café."],
    places: [["La lune est ", ["belle", "beautiful"], "."], ["Le café est ", ["chaud", "hot"], "."], ["Je lis un ", ["livre", "book"], "."]],
    house: ["maison", "house"], forgot: ["j’ai oublié ", ""], tell: ["dis-moi.", "tell me."],
    goals: {
      speak: { say: ["on parle ?", "shall we talk?"], en: "Hi, I’m learning French.", line: [["Salut,", "hi"], ["j’apprends", "I’m learning"], ["le français.", "French"]], five: [["salut", "hi"], ["je m’appelle", "my name is"], ["et toi ?", "and you?"], ["merci", "thank you"], ["à demain", "see you tomorrow"]] },
      travel: { say: ["on part quand ?", "when are we leaving?"], en: "A coffee, please.", line: [["Un", "a"], ["café,", "coffee"], ["s’il vous plaît.", "please"]], five: [["bonjour", "hello"], ["un café", "a coffee"], ["s’il vous plaît", "please"], ["merci", "thank you"], ["l’addition", "the bill"]] },
      test: { say: ["c’est quand ?", "when is it?"], en: "I have an exam soon.", line: [["J’ai", "I have"], ["bientôt", "soon"], ["un examen.", "an exam"]], five: [["l’école", "school"], ["le travail", "work"], ["la santé", "health"], ["le voyage", "travel"], ["parce que", "because"]] },
      study: { say: ["tu lis quoi ?", "what are you reading?"], en: "I’m reading a book.", line: [["Je", "I"], ["lis", "read"], ["un livre.", "a book"]], five: [["lire", "to read"], ["écrire", "to write"], ["un mot", "a word"], ["une page", "a page"], ["parce que", "because"]] },
    },
  },
  es: {
    name: "Español", en: "Spanish", exam: "DELE",
    try: { before: "Quiero un ", word: ["café", "coffee"], after: ".", again: ["Un ", "café", ", por favor."], wrong: ["train", "night"] },
    bubble: { hi: ["¡hola!", "hi!"], yum: ["ñam.", "yum."], right: ["eso es.", "that’s it."], there: ["ahí está.", "there it is."], notYet: ["todavía no.", "not yet."], nice: ["qué bonito.", "that’s nice."], all: ["eso es todo.", "that’s all."], go: ["¡vamos!", "let’s go!"], keep: ["yo las cuido.", "I’ll look after them."], howMany: ["¿cuántas?", "how many?"], suits: ["me parece bien.", "that suits me."], many: ["¿tantas?", "that many?"], back: ["has vuelto.", "you’re back."], ahYes: ["ah, sí.", "oh yes."], yes: ["¿sí?", "yes?"] },
    slider: ["Quiero ", "un ", "café."],
    places: [["La luna es ", ["bonita", "beautiful"], "."], ["El café está ", ["caliente", "hot"], "."], ["Leo un ", ["libro", "book"], "."]],
    house: ["casa", "house"], forgot: ["he olvidado ", ""], tell: ["cuéntame.", "tell me."],
    goals: {
      speak: { say: ["¿hablamos?", "shall we talk?"], en: "Hi, I’m learning Spanish.", line: [["Hola,", "hi"], ["estoy aprendiendo", "I’m learning"], ["español.", "Spanish"]], five: [["hola", "hi"], ["me llamo", "my name is"], ["¿y tú?", "and you?"], ["gracias", "thank you"], ["hasta mañana", "see you tomorrow"]] },
      travel: { say: ["¿cuándo nos vamos?", "when are we leaving?"], en: "A coffee, please.", line: [["Un", "a"], ["café,", "coffee"], ["por favor.", "please"]], five: [["hola", "hello"], ["un café", "a coffee"], ["por favor", "please"], ["gracias", "thank you"], ["la cuenta", "the bill"]] },
      test: { say: ["¿cuándo es?", "when is it?"], en: "I have an exam soon.", line: [["Pronto", "soon"], ["tengo", "I have"], ["un examen.", "an exam"]], five: [["la escuela", "school"], ["el trabajo", "work"], ["la salud", "health"], ["el viaje", "the trip"], ["porque", "because"]] },
      study: { say: ["¿qué lees?", "what are you reading?"], en: "I’m reading a book.", line: [["Estoy", "I’m"], ["leyendo", "reading"], ["un libro.", "a book"]], five: [["leer", "to read"], ["escribir", "to write"], ["una palabra", "a word"], ["una página", "a page"], ["porque", "because"]] },
    },
  },
  ja: {
    name: "日本語", en: "Japanese", exam: "JLPT",
    try: { before: "", word: ["コーヒー", "coffee", "kōhii"], after: "をください。", again: ["", "コーヒー", "をひとつ。"], wrong: ["train", "night"] },
    bubble: { hi: ["こんにちは", "hello"], yum: ["もぐもぐ", "munch munch"], right: ["そうそう", "that’s it"], there: ["あ、いた", "there it is"], notYet: ["まだ", "not yet"], nice: ["いいね", "nice"], all: ["これだけ", "that’s all"], go: ["行こう！", "let’s go!"], keep: ["預かるね", "I’ll look after them"], howMany: ["いくつ？", "how many?"], suits: ["ちょうどいい", "just right"], many: ["そんなに？", "that many?"], back: ["おかえり", "welcome back"], ahYes: ["あ、そうか", "oh, right"], yes: ["はい？", "yes?"] },
    slider: ["コーヒーを", "ください。"],
    places: [["月が", ["きれい", "beautiful", "kirei"], "です。"], ["コーヒーが", ["熱い", "hot", "あつい · atsui"], "です。"], ["", ["本", "book", "ほん · hon"], "を読みます。"]],
    house: ["家", "house", "いえ · ie"], forgot: ["", "を忘れちゃった"], tell: ["教えて", "tell me"],
    goals: {
      speak: { say: ["話そう？", "shall we talk?"], en: "Hello. I’m studying Japanese.", line: [["こんにちは。", "hello", "konnichiwa"], ["日本語を", "Japanese", "にほんごを · nihongo o"], ["勉強しています。", "I’m studying", "べんきょうしています · benkyō shite imasu"]], five: [["こんにちは", "hello", "konnichiwa"], ["はじめまして", "nice to meet you", "hajimemashite"], ["私", "I", "わたし · watashi"], ["ありがとう", "thank you", "arigatō"], ["またね", "see you", "mata ne"]] },
      travel: { say: ["いつ行く？", "when are we going?"], en: "One coffee, please.", line: [["コーヒーを", "coffee", "kōhii o"], ["ひとつ", "one", "hitotsu"], ["ください。", "please", "kudasai"]], five: [["こんにちは", "hello", "konnichiwa"], ["コーヒー", "coffee", "kōhii"], ["ください", "please", "kudasai"], ["ありがとう", "thank you", "arigatō"], ["お会計", "the bill", "おかいけい · okaikei"]] },
      test: { say: ["いつ？", "when is it?"], en: "I have an exam soon.", line: [["もうすぐ", "soon", "mō sugu"], ["試験が", "an exam", "しけんが · shiken ga"], ["あります。", "there is", "arimasu"]], five: [["学校", "school", "がっこう · gakkō"], ["仕事", "work", "しごと · shigoto"], ["健康", "health", "けんこう · kenkō"], ["旅行", "travel", "りょこう · ryokō"], ["だから", "so", "dakara"]] },
      study: { say: ["何読んでるの？", "what are you reading?"], en: "I read books.", line: [["私は", "I", "わたしは · watashi wa"], ["本を", "a book", "ほんを · hon o"], ["読みます。", "read", "よみます · yomimasu"]], five: [["読む", "to read", "よむ · yomu"], ["書く", "to write", "かく · kaku"], ["言葉", "a word", "ことば · kotoba"], ["ページ", "a page", "pēji"], ["だから", "so", "dakara"]] },
    },
  },
};

export const GOAL_TEXT: Record<GoalId, { t: string; d: string; do: string; use: string }> = {
  speak: { t: "To speak with people", d: "A chat with family or friends", do: "speak with people", use: "You can use them the first time you meet someone." },
  travel: { t: "To travel", d: "Order food and find my way", do: "travel", use: "You can use them in a café." },
  test: { t: "To pass a test", d: "School, or an exam like EXAM", do: "pass your test", use: "These topics come up a lot in language tests." },
  study: { t: "To study or write well", d: "Read, then write", do: "study and write", use: "You can use them to write your first line." },
  own: { t: "Something else", d: "I’ll write my own", do: "get started", use: "You can use them the first time you meet someone." },
};

/** Languages the site teaches. Those without words above carry on in the usual onboarding. */
export const CHOICES: [string, string][] = [["fr", "Français"], ["es", "Español"], ["ja", "日本語"], ["de", "Deutsch"], ["it", "Italiano"], ["pt", "Português"], ["zh", "中文"], ["th", "ไทย"], ["en", "English"]];
