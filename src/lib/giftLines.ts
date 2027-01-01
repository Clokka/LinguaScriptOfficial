// What you can say with a gift, and how you ask to borrow something. Nobody types: the database keeps only the
// number (docs/sql/gifts.sql), so NEVER change the order; edit the words freely. They must make sense with any gift.
// 0 for you | 1 hope you like it | 2 love yours (only when sending one back) | 3 welcome (only for a new friend) | 4 borrow the cap | 5 borrow the shoes
const LINES: Record<string, string[]> = {
  en: ["This is for you.", "I hope you like it.", "I love your gift!", "Welcome!", "Can I borrow your cap?", "Can I borrow your shoes?"],
  fr: ["C’est pour toi.", "J’espère que ça te plaît.", "J’adore ton cadeau\u00a0!", "Bienvenue\u00a0!", "Tu me prêtes ta casquette\u00a0?", "Tu me prêtes tes chaussures\u00a0?"],
  es: ["Es para ti.", "Espero que te guste.", "¡Me encanta tu regalo!", "¡Te doy la bienvenida!", "¿Me prestas tu gorra?", "¿Me prestas tus zapatos?"],
  it: ["È per te.", "Spero che ti piaccia.", "Adoro il tuo regalo!", "Ti do il benvenuto!", "Mi presti il tuo cappellino?", "Mi presti le tue scarpe?"],
  pt: ["É para ti.", "Espero que gostes.", "Adoro o teu presente!", "Boas-vindas!", "Emprestas-me o teu boné?", "Emprestas-me os teus sapatos?"],
  de: ["Das ist für dich.", "Ich hoffe, es gefällt dir.", "Ich liebe dein Geschenk!", "Willkommen!", "Leihst du mir deine Kappe?", "Leihst du mir deine Schuhe?"],
  ja: ["これはあなたへのプレゼントです。", "気に入ってくれるとうれしいです。", "プレゼント、とても気に入りました。", "ようこそ！", "帽子を貸してくれますか？", "靴を貸してくれますか？"],
  zh: ["这是给你的。", "希望你喜欢。", "我很喜欢你的礼物！", "欢迎！", "可以把你的帽子借给我吗？", "可以把你的鞋子借给我吗？"],
};
export const giftLang = (lang: string) => (LINES[lang] ? lang : "en");
export const giftLine = (n: number, lang: string) => LINES[giftLang(lang)][n] ?? LINES.en[n] ?? "";
export const linesFor = (welcome: boolean, back: boolean) => (welcome ? [3, 0, 1] : back ? [2, 0, 1] : [0, 1]);

export interface GiftItem { id: string; name: string; /** "the tulips are" */ many?: boolean; own?: boolean }
export const GIFT_ITEMS: GiftItem[] = [
  { id: "tulips", name: "Tulips", many: true }, { id: "rose", name: "Rose" }, { id: "star", name: "Star" }, { id: "balloon", name: "Balloon" },
  { id: "trucker_hat", name: "Cap", own: true }, { id: "sneakers", name: "Shoes", many: true, own: true },
];
export const giftItem = (id: string) => GIFT_ITEMS.find((i) => i.id === id) ?? GIFT_ITEMS[0];
/** Things that stand beside the animal. */
export const SIDE = ["rose", "tulips", "star", "balloon"];
