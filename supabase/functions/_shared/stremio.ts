// Pure add-on rules shared with the configuration page and regression tests.
export const STREMIO_LANGUAGES: Record<string, string> = {
  en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese",
  ja: "Japanese", ko: "Korean", zh: "Chinese", ru: "Russian", ar: "Arabic", nl: "Dutch",
  pl: "Polish", sv: "Swedish", tr: "Turkish", hi: "Hindi", th: "Thai", uk: "Ukrainian",
  vi: "Vietnamese", id: "Indonesian", ms: "Malay", da: "Danish", no: "Norwegian",
  fi: "Finnish", el: "Greek", he: "Hebrew", cs: "Czech", ro: "Romanian", hu: "Hungarian",
  bg: "Bulgarian", hr: "Croatian", sr: "Serbian", sk: "Slovak", sl: "Slovenian", bn: "Bengali",
};
export const STREMIO_ISO3: Record<string, string[]> = {
  en: ["eng"], es: ["spa", "spn", "ea"], fr: ["fre", "fra"], de: ["ger", "deu"], it: ["ita"],
  pt: ["por", "pob", "pt-br"], ja: ["jpn"], ko: ["kor"], zh: ["chi", "zho", "zht", "zhe"],
  ru: ["rus"], ar: ["ara"], nl: ["dut", "nld"], pl: ["pol"], sv: ["swe"], tr: ["tur"],
  hi: ["hin"], th: ["tha"], uk: ["ukr"], vi: ["vie"], id: ["ind"], ms: ["may", "msa"],
  da: ["dan"], no: ["nor", "nob", "nno"], fi: ["fin"], el: ["gre", "ell"], he: ["heb"],
  cs: ["cze", "ces"], ro: ["rum", "ron"], hu: ["hun"], bg: ["bul"], hr: ["hrv"],
  sr: ["srp"], sk: ["slo", "slk"], sl: ["slv"], bn: ["ben"],
};
export interface StremioCue { start: number; end: number; text: string }
export function parseStremioConfig(cfg: string) {
  const match = /^([a-z]{2})-([a-z]{2})$/.exec(cfg);
  if (!match || !STREMIO_LANGUAGES[match[1]] || !STREMIO_LANGUAGES[match[2]] || match[1] === match[2]) return null;
  return { learn: match[1], native: match[2] };
}
export function parseStremioSubs(text: string): StremioCue[] {
  const seconds = (raw: string) => {
    const m = /(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/.exec(raw);
    return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`) : NaN;
  };
  return text.replace(/^\uFEFF/, "").replace(/\r/g, "").split(/\n{2,}/).flatMap(block => {
    const rows = block.split("\n"), i = rows.findIndex(row => row.includes("-->"));
    if (i < 0) return [];
    const [a, b] = rows[i].split("-->"), start = seconds(a), end = seconds(b);
    const body = rows.slice(i + 1).join(" ").replace(/<[^>]+>/g, "").replace(/\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
    return Number.isFinite(start) && end > start && body ? [{ start, end, text: body }] : [];
  });
}
function srtTime(sec: number) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}
export function renderDualSubs(cues: StremioCue[], translated: string[]) {
  if (!cues.length || translated.length !== cues.length || translated.some(t => !t?.trim())) {
    throw new Error("Incomplete dual subtitles; retry translation rather than caching a single-language file");
  }
  const clean = (s: string) => s.replace(/<[^>]*>/g, "").replace(/[\r\n]+/g, " ").trim();
  // Plain UTF-8 SRT: both lines survive on TV/Android players without HTML support.
  return cues.map((cue, i) => `${i + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${clean(cue.text)}\n${clean(translated[i])}`).join("\n\n") + "\n";
}
export function alignStremioCues(cues: StremioCue[], native: StremioCue[]): string[] {
  // Only reuse near-identical timings; different releases can be seconds apart.
  return cues.map(cue => native.filter(other => Math.abs(other.start - cue.start) <= 0.6 && Math.abs(other.end - cue.end) <= 0.8).map(other => other.text).join(" "));
}
export async function translateStremioCues(cues: StremioCue[], translate: (texts: string[]) => Promise<string[]>) {
  const batches: { start: number; texts: string[] }[] = [];
  for (let i = 0; i < cues.length;) {
    const start = i, texts: string[] = [];
    let chars = 0;
    while (i < cues.length && texts.length < 40 && (texts.length === 0 || chars + cues[i].text.length < 3000)) {
      texts.push(cues[i].text); chars += cues[i].text.length + 1; i++;
    }
    batches.push({ start, texts });
  }
  const result = new Array<string>(cues.length).fill("");
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, batches.length) }, async () => {
    while (next < batches.length) {
      const batch = batches[next++];
      const rows = await translate(batch.texts);
      if (rows.length !== batch.texts.length || rows.some(row => !row?.trim())) throw new Error("Translation returned missing subtitle lines");
      rows.forEach((row, i) => { result[batch.start + i] = row; });
    }
  }));
  return result;
}