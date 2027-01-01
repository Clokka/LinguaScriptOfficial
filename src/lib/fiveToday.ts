// The same 5 words for everyone learning a language today: the next 5 of the most common words.
import { topWords, type TopWord } from "@/lib/filmCoverage";

export async function fiveToday(lang: string): Promise<TopWord[]> {
  const list = (await topWords(lang, 300)).filter((w) => w.m && w.w.length > 2 && w.w.length < 14);
  const day = Math.floor(Date.now() / 86400000), sets = Math.floor(list.length / 5);
  return sets ? list.slice((day % sets) * 5, (day % sets) * 5 + 5) : [];
}
