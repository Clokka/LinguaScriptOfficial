// The 10 questions friends answer. Nobody types: you tap one of 4 whole answers, so a line can never
// come out as nonsense and there is no free text between people. The database keeps only the numbers
// (supabase/migrations/20261231180000_friends_page.sql), so NEVER change the order; edit the words freely.
// One line = question | answer | answer | answer | answer.
type Q = { ask: string; answers: string[] };
const read = (t: string): Q[] => t.trim().split("\n").map((l) => { const [ask, ...answers] = l.trim().replace(/ \?/g, "\u00a0?").split("|").map((x) => x.trim()); return { ask, answers }; });

const BANK: Record<string, Q[]> = {
  en: read(`
    Where do you live? | I live near the sea. | I live in a small town. | I live in a big city. | I live in the countryside.
    What do you like doing? | I like listening to music. | I like cooking. | I like reading. | I like playing football.
    What are you doing tonight? | I'm watching a film. | I'm staying at home. | I'm seeing my friends. | I'm going to bed early.
    What do you like eating? | I love pizza. | I love pasta. | I love chocolate. | I love fruit.
    Do you have a pet? | Yes, I have a dog. | Yes, I have a cat. | No, but I'd like one. | Yes, I have a chameleon.
    How are you today? | I'm very well, thank you. | I'm a bit sleepy. | So-so. | I'm hungry.
    What do you drink in the morning? | I drink coffee. | I drink tea. | I drink water. | I drink orange juice.
    Why are you learning this language? | To travel. | For my studies. | To talk with someone. | Because I like the films.
    What's your favourite season? | I prefer spring. | I prefer summer. | I prefer autumn. | I prefer winter.
    What do you do at the weekend? | I sleep a lot. | I see my friends. | I do sport. | I watch films.`),
  fr: read(`
    Tu habites où ? | J'habite près de la mer. | J'habite dans une petite ville. | J'habite dans une grande ville. | J'habite à la campagne.
    Tu aimes faire quoi ? | J'aime écouter de la musique. | J'aime cuisiner. | J'aime lire. | J'aime jouer au foot.
    Tu fais quoi ce soir ? | Je regarde un film. | Je reste à la maison. | Je vois mes amis. | Je me couche tôt.
    Tu aimes manger quoi ? | J'adore la pizza. | J'adore les pâtes. | J'adore le chocolat. | J'adore les fruits.
    Tu as un animal ? | Oui, j'ai un chien. | Oui, j'ai un chat. | Non, mais j'aimerais bien. | Oui, j'ai un caméléon.
    Ça va aujourd'hui ? | Ça va très bien, merci. | J'ai un peu sommeil. | Comme ci, comme ça. | J'ai faim.
    Tu bois quoi le matin ? | Je bois du café. | Je bois du thé. | Je bois de l'eau. | Je bois du jus d'orange.
    Pourquoi tu apprends cette langue ? | Pour voyager. | Pour mes études. | Pour parler avec quelqu'un. | Parce que j'aime les films.
    Tu préfères quelle saison ? | Je préfère le printemps. | Je préfère l'été. | Je préfère l'automne. | Je préfère l'hiver.
    Tu fais quoi le week-end ? | Je dors beaucoup. | Je vois mes amis. | Je fais du sport. | Je regarde des films.`),
  es: read(`
    ¿Dónde vives? | Vivo cerca del mar. | Vivo en un pueblo pequeño. | Vivo en una ciudad grande. | Vivo en el campo.
    ¿Qué te gusta hacer? | Me gusta escuchar música. | Me gusta cocinar. | Me gusta leer. | Me gusta jugar al fútbol.
    ¿Qué haces esta noche? | Veo una película. | Me quedo en casa. | Quedo con mis amigos. | Me acuesto temprano.
    ¿Qué te gusta comer? | Me encanta la pizza. | Me encanta la pasta. | Me encanta el chocolate. | Me encanta la fruta.
    ¿Tienes mascota? | Sí, tengo un perro. | Sí, tengo un gato. | No, pero me gustaría. | Sí, tengo un camaleón.
    ¿Cómo estás hoy? | Estoy muy bien, gracias. | Tengo un poco de sueño. | Más o menos. | Tengo hambre.
    ¿Qué bebes por la mañana? | Bebo café. | Bebo té. | Bebo agua. | Bebo zumo de naranja.
    ¿Por qué aprendes este idioma? | Para viajar. | Para mis estudios. | Para hablar con alguien. | Porque me gustan las películas.
    ¿Qué estación prefieres? | Prefiero la primavera. | Prefiero el verano. | Prefiero el otoño. | Prefiero el invierno.
    ¿Qué haces el fin de semana? | Duermo mucho. | Veo a mis amigos. | Hago deporte. | Veo películas.`),
  it: read(`
    Dove abiti? | Abito vicino al mare. | Abito in una piccola città. | Abito in una grande città. | Abito in campagna.
    Cosa ti piace fare? | Mi piace ascoltare la musica. | Mi piace cucinare. | Mi piace leggere. | Mi piace giocare a calcio.
    Cosa fai stasera? | Guardo un film. | Resto a casa. | Vedo i miei amici. | Vado a letto presto.
    Cosa ti piace mangiare? | Adoro la pizza. | Adoro la pasta. | Adoro il cioccolato. | Adoro la frutta.
    Hai un animale? | Sì, ho un cane. | Sì, ho un gatto. | No, ma mi piacerebbe. | Sì, ho un camaleonte.
    Come stai oggi? | Sto molto bene, grazie. | Ho un po' di sonno. | Così così. | Ho fame.
    Cosa bevi la mattina? | Bevo il caffè. | Bevo il tè. | Bevo l'acqua. | Bevo il succo d'arancia.
    Perché impari questa lingua? | Per viaggiare. | Per i miei studi. | Per parlare con qualcuno. | Perché mi piacciono i film.
    Quale stagione preferisci? | Preferisco la primavera. | Preferisco l'estate. | Preferisco l'autunno. | Preferisco l'inverno.
    Cosa fai nel fine settimana? | Dormo molto. | Vedo i miei amici. | Faccio sport. | Guardo dei film.`),
  pt: read(`
    Onde moras? | Moro perto do mar. | Moro numa cidade pequena. | Moro numa cidade grande. | Moro no campo.
    O que gostas de fazer? | Gosto de ouvir música. | Gosto de cozinhar. | Gosto de ler. | Gosto de jogar futebol.
    O que vais fazer hoje à noite? | Vou ver um filme. | Vou ficar em casa. | Vou ver os meus amigos. | Vou dormir cedo.
    O que gostas de comer? | Adoro pizza. | Adoro massa. | Adoro chocolate. | Adoro fruta.
    Tens um animal? | Sim, tenho um cão. | Sim, tenho um gato. | Não, mas gostava de ter. | Sim, tenho um camaleão.
    Como estás hoje? | Estou muito bem. | Estou com um pouco de sono. | Mais ou menos. | Estou com fome.
    O que bebes de manhã? | Bebo café. | Bebo chá. | Bebo água. | Bebo sumo de laranja.
    Porque aprendes esta língua? | Para viajar. | Para os meus estudos. | Para falar com alguém. | Porque gosto dos filmes.
    Que estação preferes? | Prefiro a primavera. | Prefiro o verão. | Prefiro o outono. | Prefiro o inverno.
    O que fazes no fim de semana? | Durmo muito. | Vejo os meus amigos. | Faço desporto. | Vejo filmes.`),
  de: read(`
    Wo wohnst du? | Ich wohne am Meer. | Ich wohne in einer kleinen Stadt. | Ich wohne in einer großen Stadt. | Ich wohne auf dem Land.
    Was machst du gern? | Ich höre gern Musik. | Ich koche gern. | Ich lese gern. | Ich spiele gern Fußball.
    Was machst du heute Abend? | Ich sehe einen Film. | Ich bleibe zu Hause. | Ich treffe meine Freunde. | Ich gehe früh ins Bett.
    Was isst du gern? | Ich liebe Pizza. | Ich liebe Nudeln. | Ich liebe Schokolade. | Ich liebe Obst.
    Hast du ein Haustier? | Ja, ich habe einen Hund. | Ja, ich habe eine Katze. | Nein, aber ich hätte gern eins. | Ja, ich habe ein Chamäleon.
    Wie geht es dir heute? | Sehr gut, danke. | Ich bin ein bisschen müde. | Es geht so. | Ich habe Hunger.
    Was trinkst du morgens? | Ich trinke Kaffee. | Ich trinke Tee. | Ich trinke Wasser. | Ich trinke Orangensaft.
    Warum lernst du diese Sprache? | Um zu reisen. | Für mein Studium. | Um mit jemandem zu sprechen. | Weil ich die Filme mag.
    Welche Jahreszeit magst du am liebsten? | Ich mag den Frühling. | Ich mag den Sommer. | Ich mag den Herbst. | Ich mag den Winter.
    Was machst du am Wochenende? | Ich schlafe viel. | Ich treffe meine Freunde. | Ich mache Sport. | Ich sehe Filme.`),
  ja: read(`
    どこに住んでいますか？ | 海の近くに住んでいます。 | 小さい町に住んでいます。 | 大きい町に住んでいます。 | 田舎に住んでいます。
    何をするのが好きですか？ | 音楽を聞くのが好きです。 | 料理をするのが好きです。 | 本を読むのが好きです。 | サッカーをするのが好きです。
    今晩、何をしますか？ | 映画を見ます。 | 家にいます。 | 友だちに会います。 | 早く寝ます。
    食べ物は何が好きですか？ | ピザが大好きです。 | パスタが大好きです。 | チョコレートが大好きです。 | 果物が大好きです。
    ペットがいますか？ | はい、犬がいます。 | はい、猫がいます。 | いいえ、でもほしいです。 | はい、カメレオンがいます。
    今日は元気ですか？ | はい、とても元気です。 | 少し眠いです。 | まあまあです。 | おなかがすきました。
    朝、何を飲みますか？ | コーヒーを飲みます。 | お茶を飲みます。 | 水を飲みます。 | オレンジジュースを飲みます。
    どうしてこの言葉を勉強していますか？ | 旅行のためです。 | 学校の勉強のためです。 | 話したい人がいるからです。 | 映画が好きだからです。
    どの季節が好きですか？ | 春が好きです。 | 夏が好きです。 | 秋が好きです。 | 冬が好きです。
    週末は何をしますか？ | たくさん寝ます。 | 友だちに会います。 | スポーツをします。 | 映画を見ます。`),
  zh: read(`
    你住在哪儿？ | 我住在海边。 | 我住在小城市。 | 我住在大城市。 | 我住在乡下。
    你喜欢做什么？ | 我喜欢听音乐。 | 我喜欢做饭。 | 我喜欢看书。 | 我喜欢踢足球。
    你今晚做什么？ | 我看电影。 | 我在家。 | 我跟朋友见面。 | 我早点睡觉。
    你喜欢吃什么？ | 我很喜欢吃比萨。 | 我很喜欢吃意大利面。 | 我很喜欢吃巧克力。 | 我很喜欢吃水果。
    你有宠物吗？ | 有，我有一只狗。 | 有，我有一只猫。 | 没有，但是我想要一只。 | 有，我有一只变色龙。
    你今天好吗？ | 我很好，谢谢。 | 我有点儿困。 | 还可以。 | 我饿了。
    你早上喝什么？ | 我喝咖啡。 | 我喝茶。 | 我喝水。 | 我喝橙汁。
    你为什么学这个语言？ | 为了旅行。 | 为了学习。 | 为了跟一个人聊天。 | 因为我喜欢电影。
    你喜欢哪个季节？ | 我喜欢春天。 | 我喜欢夏天。 | 我喜欢秋天。 | 我喜欢冬天。
    你周末做什么？ | 我睡很多觉。 | 我跟朋友见面。 | 我做运动。 | 我看电影。`),
};

export const QUESTIONS = BANK.en.length;
/** A language we have no lines for yet shows English. */
export const askLang = (lang: string) => (BANK[lang] ? lang : "en");
export const question = (q: number, lang: string): Q => (BANK[askLang(lang)] ?? BANK.en)[q % QUESTIONS];
/** The same number for everyone on the same UTC day, and the same sum the database does. */
export const questionOn = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000) % QUESTIONS;
