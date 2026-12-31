// The LinguaScript: the chameleon asks something, and you answer with your own words.
// Phrases come from packages/core/src/phrases (Français and Español). Finished ones are saved in the
// account (table linguascripts: status completed, gap_answer = the phrase's id), so they follow you everywhere.
import { supabase } from "@/integrations/supabase/client";
import { phrasesFor, unlockedPhrases, type EssentialPhrase } from "@linguascript/core/phrases";
import { getMyLinguaScripts, saveMyLinguaScript } from "@/lib/pillars";

export const SCRIPT_LANGS = ["fr", "es"];

/** What the chameleon says before each phrase, and what it means. */
const ASKS: Record<string, [string, string]> = {
  "fr-a1-01": ["Bonjour !", "Hello!"],
  "fr-a1-02": ["Comment tu t'appelles ?", "What's your name?"],
  "fr-a1-03": ["Tu viens d'où ?", "Where are you from?"],
  "fr-a1-04": ["Tu habites où ?", "Where do you live?"],
  "fr-a1-05": ["Tu aimes le sport ?", "Do you like sport?"],
  "fr-a1-06": ["Tu veux un café ?", "Do you want a coffee?"],
  "fr-a1-07": ["Vous désirez ?", "What would you like?"],
  "fr-a1-08": ["Voici votre billet.", "Here is your ticket."],
  "fr-a1-09": ["Je peux vous aider ?", "Can I help you?"],
  "fr-a1-10": ["Vous tournez à gauche, puis à droite.", "You turn left, then right."],
  "fr-a1-11": ["Tu as des frères et sœurs ?", "Do you have brothers or sisters?"],
  "fr-a1-12": ["Tu travailles quand ?", "When do you work?"],
  "fr-a2-01": ["Tu as fait quoi ce week-end ?", "What did you do this weekend?"],
  "fr-a2-02": ["Tu fais quoi demain ?", "What are you doing tomorrow?"],
  "fr-a2-03": ["Je suis libre ce soir.", "I'm free tonight."],
  "fr-a2-04": ["On va au cinéma ?", "Shall we go to the cinema?"],
  "fr-a2-05": ["Tu viens avec nous ?", "Are you coming with us?"],
  "fr-a2-06": ["Lequel est moins cher ?", "Which one is cheaper?"],
  "fr-a2-07": ["Tu connais le Canada ?", "Do you know Canada?"],
  "fr-a2-08": ["Ça va ?", "How are you?"],
  "fr-a2-09": ["Vous cherchez quelque chose ?", "Are you looking for something?"],
  "fr-a2-10": ["Vous avez choisi ?", "Have you chosen?"],
  "fr-a2-11": ["Tu parles bien français !", "You speak French well!"],
  "fr-a2-12": ["Il y a un problème ?", "Is there a problem?"],
  "es-a1-01": ["¡Hola!", "Hi!"],
  "es-a1-02": ["¿Cómo te llamas?", "What's your name?"],
  "es-a1-03": ["¿De dónde eres?", "Where are you from?"],
  "es-a1-04": ["¿Dónde vives?", "Where do you live?"],
  "es-a1-05": ["¿Te gusta el deporte?", "Do you like sport?"],
  "es-a1-06": ["¿Quieres un café?", "Do you want a coffee?"],
  "es-a1-07": ["¿Qué desea?", "What would you like?"],
  "es-a1-08": ["Es muy bonito, ¿verdad?", "It's very pretty, isn't it?"],
  "es-a1-09": ["¿Te puedo ayudar?", "Can I help you?"],
  "es-a1-10": ["Gira a la izquierda y luego a la derecha.", "Turn left and then right."],
  "es-a1-11": ["¿Tienes hermanos?", "Do you have brothers or sisters?"],
  "es-a1-12": ["¿Cuándo trabajas?", "When do you work?"],
  "es-a2-01": ["¿Qué hiciste el fin de semana?", "What did you do at the weekend?"],
  "es-a2-02": ["¿Qué haces mañana?", "What are you doing tomorrow?"],
  "es-a2-03": ["Estoy libre esta noche.", "I'm free tonight."],
  "es-a2-04": ["¿Vamos al cine?", "Shall we go to the cinema?"],
  "es-a2-05": ["¿Vienes con nosotros?", "Are you coming with us?"],
  "es-a2-06": ["¿Cuál es más barato?", "Which one is cheaper?"],
  "es-a2-07": ["¿Conoces México?", "Do you know Mexico?"],
  "es-a2-08": ["¿Qué tal?", "How are you?"],
  "es-a2-09": ["¿Buscas algo?", "Are you looking for something?"],
  "es-a2-10": ["¿Qué van a pedir?", "What will you have?"],
  "es-a2-11": ["¡Hablas muy bien español!", "You speak Spanish very well!"],
  "es-a2-12": ["¿Hay algún problema?", "Is there a problem?"],
};
export const askFor = (p: EssentialPhrase): [string, string] =>
  ASKS[p.id] ?? (p.id.startsWith("es") ? ["¿Cómo se dice esto?", "How do you say this?"] : ["Comment on dit ça ?", "How do you say this?"]);
export const ANDYOU: Record<string, [string, string]> = { fr: ["Et toi ?", "And you?"], es: ["¿Y tú?", "And you?"] };

/** A piece without its punctuation, for the word tiles. */
export const bare = (t: string) => t.replace(/[¿?¡!.,;:]/g, "").trim();

/** Two pieces from the phrases next to this one, so there is something to choose from. */
export function extraTiles(lang: string, p: EssentialPhrase): string[] {
  const book = phrasesFor(lang), i = book.findIndex((x) => x.id === p.id);
  const mine = new Set([...p.parts.map(([t]) => bare(t)), ...(p.swap?.options ?? []).map(bare)].map((t) => t.toLowerCase()));
  const near = [1, 2, 3, 4].flatMap((n) => (book[(i + n) % book.length]?.parts ?? []).map(([t]) => bare(t)));
  return [...new Set(near)].filter((t) => t.length > 2 && !mine.has(t.toLowerCase())).slice(0, 2);
}

/** The next one to make: phrases your saved words already cover first, then introductions onwards. */
export function nextPhrase(lang: string, words: Iterable<string>, made: Set<string>): EssentialPhrase | undefined {
  const left = (l: EssentialPhrase[]) => l.find((p) => !made.has(p.id));
  return left(unlockedPhrases(lang, words)) ?? left(phrasesFor(lang)) ?? phrasesFor(lang)[0];
}

export interface MyScript { text: string; translation: string; phrase: string; at: string }

export async function loadMine(userId: string | undefined, lang: string): Promise<MyScript[]> {
  const here = getMyLinguaScripts(lang).map((s) => ({ text: s.text, translation: s.translation, phrase: s.interest, at: s.at }));
  if (!userId) return here;
  const { data, error } = await supabase.from("linguascripts").select("sentence, translation, gap_answer, created_at")
    .eq("user_id", userId).eq("language", lang).eq("status", "completed").like("gap_answer", `${lang}-%`)
    .order("created_at", { ascending: false }).limit(300);
  if (error) console.error("[linguascripts] load", error);
  const saved = ((data ?? []) as any[]).map((r) => ({ text: r.sentence, translation: r.translation, phrase: r.gap_answer, at: r.created_at }));
  const seen = new Set(saved.map((s) => s.text));
  const extra = here.filter((h) => !seen.has(h.text));
  // Made before signing up (or while offline): put them in the account now.
  const move = extra.filter((h) => phrasesFor(lang).some((p) => p.id === h.phrase));
  if (!error && move.length) void supabase.from("linguascripts").insert(move.map((h) => ({
    user_id: userId, language: lang, target_word: h.phrase, sentence: h.text, translation: h.translation,
    status: "completed", correct: true, completed_at: h.at, created_at: h.at, word_state: "orange", gap_answer: h.phrase,
  })) as any).then(({ error: e }) => { if (e) console.error("[linguascripts] move", e); });
  return [...saved, ...extra].sort((a, b) => b.at.localeCompare(a.at));
}

/** Save it. False when it could only be kept on this device. */
export async function saveMine(userId: string | undefined, lang: string, p: EssentialPhrase, text: string, translation: string): Promise<boolean> {
  if (userId) {
    const now = new Date().toISOString();
    const { error } = await supabase.from("linguascripts").insert({
      user_id: userId, language: lang, target_word: p.keys[0].split("|")[0], sentence: text, translation,
      interest: p.topic, status: "completed", correct: true, completed_at: now, word_state: "orange", gap_answer: p.id,
    } as any);
    if (!error) return true;
    console.error("[linguascripts] save", error);
  }
  saveMyLinguaScript(lang, { text, translation, words: p.keys, interest: p.id, score: 50, at: new Date().toISOString() });
  return false;
}
