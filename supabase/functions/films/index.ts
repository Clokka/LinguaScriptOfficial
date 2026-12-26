// Films and series for a learner's level, with covers from TMDB.
//   GET /functions/v1/films?lang=fr&level=beginner&country=GB   covers + where to watch, for one level
//   GET /functions/v1/films?lang=fr&grid=1                      covers only, for all 50 titles
//   GET /functions/v1/films?check=1                             does the saved TMDB key work? (never returns the key)
// The key stays on the server. The list of titles is public/brand/film-picks.json on our own site.
// "Where to watch" comes from JustWatch, through TMDB.
type Pick = [string, string, number, "tv" | "movie", "b" | "i" | "a", 0 | 1, string]; // title, English, year, kind, level, show on home, why
type Hit = { id: number; original_language: string; adult?: boolean; poster_path: string | null; backdrop_path?: string | null; release_date?: string; first_air_date?: string };
type Provider = { provider_name: string; logo_path?: string };

const LIST = "https://linguascript.co.uk/brand/film-picks.json";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (body: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": cache } });

let kept: { at: number; picks: Record<string, Pick[]> } | null = null;
async function picks(): Promise<Record<string, Pick[]>> {
  if (kept && Date.now() - kept.at < 600_000) return kept.picks;
  const r = await fetch(LIST, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("no list");
  kept = { at: Date.now(), picks: await r.json() };
  return kept.picks;
}

// The secret may hold a short API key or the long read token, under any name with TMDB in it.
const savedKeys = () => Object.entries(Deno.env.toObject()).filter(([k, v]) => /tmdb/i.test(k) && v).map(([, v]) => v.trim());

async function ask(key: string, path: string, params: Record<string, string> = {}, again = 2): Promise<{ status: number; data: any }> { // deno-lint-ignore-line no-explicit-any
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const long = key.startsWith("eyJ");
  if (!long) url.searchParams.set("api_key", key);
  const r = await fetch(url, { headers: long ? { Authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(8000) });
  if (r.status === 429 && again) { await new Promise((ok) => setTimeout(ok, 700)); return ask(key, path, params, again - 1); }
  return { status: r.status, data: await r.json().catch(() => null) };
}

const LEVEL: Record<string, Pick[4]> = { beginner: "b", intermediate: "i", advanced: "a" };
const TMDB_LANG: Record<string, string> = { ja: "ja-JP", fr: "fr-FR", en: "en-GB", zh: "zh-CN", it: "it-IT", pt: "pt-BR", ko: "ko-KR" };
const SPOKEN: Record<string, string[]> = { zh: ["zh", "cn"] };

// Only accept the right original language and a year close to ours: no cover is better than the wrong one.
function best(results: Hit[], year: number, lang: string): Hit | null {
  return results.find((r) => {
    const y = Number(String(r.release_date ?? r.first_air_date ?? "").slice(0, 4));
    return (SPOKEN[lang] ?? [lang]).includes(r.original_language) && !r.adult && !!r.poster_path && (!year || Math.abs(y - year) <= 1);
  }) ?? null;
}
const places = (list?: Provider[]) => (list ?? []).filter((x) => !/with ads$/i.test(x.provider_name)).slice(0, 8).map((x) => ({ name: x.provider_name, logo: x.logo_path ?? null }));

async function find(key: string, p: Pick, lang: string, country: string, where: boolean) {
  const [native, english, year, kind, level] = p;
  let hit: Hit | null = null;
  for (const query of new Set([native, english])) {
    hit = best((await ask(key, `/search/${kind}`, { query, language: TMDB_LANG[lang], include_adult: "false" })).data?.results ?? [], year, lang);
    if (hit) break;
  }
  if (!hit) return null;
  const film = { id: hit.id, kind, native, level, poster: hit.poster_path, backdrop: hit.backdrop_path ?? null };
  if (!where) return film;
  const here = (await ask(key, `/${kind}/${hit.id}/watch/providers`)).data?.results?.[country];
  return { ...film, places: { stream: places(here?.flatrate), free: places([...(here?.free ?? []), ...(here?.ads ?? [])]), rent: places(here?.rent), buy: places(here?.buy) }, watch: places(here?.flatrate).map((x) => x.name), watchLink: here?.link ?? null };
}

// A few at a time, so TMDB doesn't slow us down.
async function each<T, R>(items: T[], size: number, job: (x: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await job(items[i]).catch(() => null); } }));
  return out;
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const q = new URL(req.url).searchParams;
  const keys = savedKeys();
  const answers = await Promise.all(keys.map((k) => ask(k, "/configuration").then((r) => r.status).catch(() => 0)));
  if (q.get("check")) return json({ saved: keys.length, works: answers.includes(200), answers });
  const lang = q.get("lang") ?? "", level = LEVEL[q.get("level") ?? ""], grid = q.get("grid") === "1";
  const country = /^[A-Z]{2}$/.test(q.get("country") ?? "") ? q.get("country")! : "GB";
  if (!Object.hasOwn(TMDB_LANG, lang) || (!level && !grid)) return json({ error: "Ask for a language we have, and beginner, intermediate or advanced." }, 400);
  const key = keys[answers.indexOf(200)];
  if (!key) return json({ error: "The TMDB key is missing or no longer works." }, 503);
  let list: Pick[];
  try { list = (await picks())[lang]; } catch { return json({ error: "The film list didn't load. Try again." }, 503); }
  const chosen = grid ? list : list.filter((p) => p[4] === level && p[5]);
  const films = (await each(chosen, 10, (p) => find(key, p, lang, country, !grid))).filter(Boolean);
  return json({ lang, country, films, missing: chosen.length - films.length }, 200, films.length ? "public, max-age=21600" : "no-store");
}

Deno.serve(handle);
