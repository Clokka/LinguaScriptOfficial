// Writes docs/sql/core-vocabulary.sql: fills core_vocabulary, which has been empty since the move to our own
// Supabase (25 Nov 2026). Without it, no known words turn green, no new words are added, and every level shows 0%.
//   node scripts/build-core-vocabulary.mjs
// Rows 1 to 3000 = the most used words (src/data/wordlists), in order, with the level when a published list has it.
// After that = the rest of the CEFR lists (src/data/lists), level by level. Never invent a word or a level here.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { CORPUS_TOTALS } from "./word-list-data.mjs";

const FILES = { fr: "fr", en: "en", es: "es", it: "it", de: "de", pt: "pt_br", ja: "ja", zh: "zh_cn" };
const LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2"];
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const key = (w) => w.trim().toLowerCase();

let out = `-- Fills core_vocabulary. Safe to run more than once. Made by scripts/build-core-vocabulary.mjs, don't edit by hand.
-- Nobody's saved words are touched. Learners' known words turn green in known-words.sql.
BEGIN;
`;
for (const [lang, file] of Object.entries(FILES)) {
  const level = new Map(), rest = [];
  for (const l of LEVELS) {
    const p = `../src/data/lists/${lang}-${l}.json`;
    if (!existsSync(new URL(p, import.meta.url))) continue;
    for (const [w, m] of read(p)) if (!level.has(key(w))) { level.set(key(w), l); rest.push([key(w), m, l]); }
  }
  const seen = new Set(), rows = [];
  for (const x of read(`../src/data/wordlists/${file}.json`).words) {
    const w = key(x.w);
    if (seen.has(w)) continue;
    seen.add(w);
    rows.push([w, x.m || "", level.get(w) ?? null, (x.c / CORPUS_TOTALS[file]) * 100]);
  }
  const top = rows.length;
  for (const [w, m, l] of rest) if (!seen.has(w)) { seen.add(w); rows.push([w, m || "", l, 0]); }
  for (let i = 0; i < rows.length; i += 1000) {
    out += `INSERT INTO public.core_vocabulary (language, rank, word, lemma, translation, cefr_level, frequency_weight) VALUES\n`
      + rows.slice(i, i + 1000).map(([w, m, l, c], j) => `(${q(lang)},${i + j + 1},${q(w)},${q(w)},${m ? q(m.slice(0, 120)) : "NULL"},${l ? q(l) : "NULL"},${c ? c.toFixed(4) : 0})`).join(",\n")
      + `\nON CONFLICT DO NOTHING;\n`;
  }
  console.log(lang, "most used", top, "with levels", rows.length);
}
writeFileSync(new URL("../docs/sql/core-vocabulary.sql", import.meta.url), out + "COMMIT;\n");
