import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { STREMIO_LANGUAGES, STREMIO_ISO3, parseStremioConfig, parseStremioSubs, renderDualSubs, translateStremioCues, alignStremioCues } from "../supabase/functions/_shared/stremio";

for (const learn of Object.keys(STREMIO_LANGUAGES)) {
  for (const native of Object.keys(STREMIO_LANGUAGES)) {
    assert.deepEqual(parseStremioConfig(`${learn}-${native}`), learn === native ? null : { learn, native });
  }
  assert.ok(STREMIO_ISO3[learn]?.length, `${learn} must be discoverable in Stremio`);
}
assert.equal(parseStremioConfig("xx-en"), null);
assert.deepEqual(parseStremioConfig("zh-th"), { learn: "zh", native: "th" });
const cues = parseStremioSubs("1\n00:00:01,000 --> 00:00:03,500\n你好\n\n2\n00:00:04,000 --> 00:00:05,000\n谢谢\n");
assert.deepEqual(cues, [{ start: 1, end: 3.5, text: "你好" }, { start: 4, end: 5, text: "谢谢" }]);
const dual = renderDualSubs(cues, ["Hello", "Thank you"]);
assert.ok(dual.includes("00:00:01,000 --> 00:00:03,500\n你好\nHello"));
assert.ok(dual.includes("谢谢\nThank you"));
assert.throws(() => renderDualSubs(cues, ["Hello", ""]), /Incomplete dual/);
// Identical text is valid for names/cognates and must still retain the second line.
assert.ok(renderDualSubs([{ start: 1, end: 2, text: "Paris" }], ["Paris"]).includes("Paris\nParis"));
assert.deepEqual(alignStremioCues(cues, [{ start: 1.1, end: 3.5, text: "Hello" }, { start: 20, end: 21, text: "Wrong release" }]), ["Hello", ""]);
const many = Array.from({ length: 125 }, (_, i) => ({ start: i, end: i + 1, text: `line ${i}` }));
let active = 0, peak = 0;
const translated = await translateStremioCues(many, async texts => {
  active++; peak = Math.max(peak, active);
  assert.ok(texts.length <= 40);
  await new Promise(resolve => setTimeout(resolve, 5));
  active--;
  return texts.map(text => `translated ${text}`);
});
assert.equal(translated[0], "translated line 0");
assert.equal(translated[124], "translated line 124");
assert.ok(peak <= 4 && peak > 1);
await assert.rejects(() => translateStremioCues(cues, async () => ["missing"]), /missing subtitle/);
console.log("Stremio: all language pairs, dual lines, timing alignment, complete translations and bounded batching passed.");

// Execute the real edge router with an isolated Deno shim and deterministic
// subtitle/translation services; no credentials, database writes or deployment.
let handler: ((request: Request) => Promise<Response>) | undefined;
const globals = globalThis as unknown as { Deno: unknown; stremioTestTranslate: (texts: string[]) => Promise<string[]> };
globals.Deno = { env: { get: () => undefined }, serve: (fn: typeof handler) => { handler = fn; } };
globals.stremioTestTranslate = async texts => texts.map(text => `English: ${text}`);
let code = await readFile(new URL("../supabase/functions/stremio-addon/index.ts", import.meta.url), "utf8");
code = code.replace('"npm:@supabase/supabase-js@2"', '"@supabase/supabase-js"')
  .replace('import { googleTranslateMany } from "../_shared/dictionary.ts";', 'const googleTranslateMany = (texts: string[]) => (globalThis as any).stremioTestTranslate(texts);')
  .replaceAll('"../_shared/scriptCheck.ts"', JSON.stringify(pathToFileURL(`${process.cwd()}/supabase/functions/_shared/scriptCheck.ts`).href))
  .replaceAll('"../_shared/stremio.ts"', JSON.stringify(pathToFileURL(`${process.cwd()}/supabase/functions/_shared/stremio.ts`).href));
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.startsWith("https://opensubtitles-v3.strem.io/")) return Response.json({ subtitles: [
    { lang: "fra", url: "https://subs.strem.io/french.srt" },
    { lang: "eng", url: "https://subs.strem.io/english.srt" },
    { lang: "fra", url: "https://untrusted.example/sub.srt" },
  ] });
  if (url === "https://subs.strem.io/french.srt") return new Response("1\n00:00:01,000 --> 00:00:03,000\nBonjour\n\n2\n00:00:04,000 --> 00:00:06,000\nMerci");
  if (url === "https://subs.strem.io/english.srt") return new Response("1\n00:00:01,000 --> 00:00:03,000\nHello\n\n2\n00:00:04,000 --> 00:00:06,000\nThank you");
  throw new Error("Unexpected outbound request");
}) as typeof fetch;
try {
  await import(`data:application/typescript;base64,${Buffer.from(code).toString("base64")}`);
  const run = handler;
  if (!run) throw new Error("Edge handler was not registered");
  const base = "https://addon.example/functions/v1/stremio-addon";
  const manifest = await (await run(new Request(`${base}/zh-th/manifest.json`))).json();
  assert.equal(manifest.version, "1.2.0");
  assert.equal(manifest.name, "LinguaScript ZH+TH");
  const configured = await run(new Request(`${base}/zh-th/configure`));
  assert.equal(configured.headers.get("location"), "https://linguascript.co.uk/stremio?learn=zh&native=th");
  assert.equal((await run(new Request(`${base}/fr-fr/manifest.json`))).status, 400);
  const options = await (await run(new Request(`${base}/fr-en/subtitles/movie/tt0133093.json`))).json();
  assert.equal(options.subtitles.length, 1, "Non-Stremio hosts must be excluded");
  assert.equal(options.subtitles[0].name, "LinguaScript French + English");
  const srt = await (await run(new Request(options.subtitles[0].url))).text();
  assert.ok(srt.includes("Bonjour\nHello"));
  assert.ok(srt.includes("Merci\nThank you"));
  // Old installed subtitle URLs (without native hints) still produce both lines.
  const oldLink = options.subtitles[0].url.split("?")[0];
  assert.ok((await (await run(new Request(oldLink))).text()).includes("Bonjour\nEnglish: Bonjour"));
  globals.stremioTestTranslate = async () => [];
  assert.equal((await run(new Request(oldLink))).status, 502, "Missing translations cannot be served/cached as single-language subtitles");
  console.log("Stremio edge flow: manifest → source selection → aligned dual SRT, configuration return and failed-translation protection passed.");
} finally {
  globalThis.fetch = originalFetch;
}