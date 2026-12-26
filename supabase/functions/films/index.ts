// Films and series for a learner's level, with covers from TMDB.
//   GET /functions/v1/films?lang=fr&level=beginner&country=GB   covers + where to watch, for one level
//   GET /functions/v1/films?lang=fr&grid=1                      covers only, for all 50 titles
//   GET /functions/v1/films?lang=fr&trending=1&country=GB       popular now in that language (level not checked)
//   GET /functions/v1/films?lang=fr&known=1&country=GB          famous films to hear again in that language
//   GET /functions/v1/films?lang=fr&id=11&kind=movie&country=GB one title: where to watch it
//   GET /functions/v1/films?check=1                             does the saved TMDB key work? (never returns the key)
// The key stays on the server. The list of titles is public/brand/film-picks.json on our own site.
// "Where to watch" comes from JustWatch, through TMDB.
type Pick = [string, string, number, "tv" | "movie", "b" | "i" | "a", 0 | 1, string]; // title, English, year, kind, level, show on home, why
type Hit = { id: number; original_language: string; popularity?: number; title?: string; name?: string; original_title?: string; original_name?: string; adult?: boolean; poster_path: string | null; backdrop_path?: string | null; release_date?: string; first_air_date?: string };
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
const TMDB_LANG: Record<string, string> = { ja: "ja-JP", fr: "fr-FR", en: "en-GB", zh: "zh-CN", it: "it-IT", pt: "pt-BR", ko: "ko-KR", es: "es-ES", de: "de-DE" }; // es and de have no level list yet
const SPOKEN: Record<string, string[]> = { zh: ["zh", "cn"] };

// Only accept the right original language and a year close to ours: no cover is better than the wrong one.
// Of those, the one with the same name wins, so a "making of" never beats the film.
const plain = (t?: string) => (t ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, "et").replace(/[^\p{L}\p{N}]/gu, "");
function best(results: Hit[], year: number, lang: string, names: string[]): Hit | null {
  const want = names.map(plain);
  const ok = results.filter((r) => {
    const y = Number(String(r.release_date ?? r.first_air_date ?? "").slice(0, 4));
    return (SPOKEN[lang] ?? [lang]).includes(r.original_language) && !r.adult && !!r.poster_path && (!year || Math.abs(y - year) <= 1) && !/making.?of/i.test(r.title ?? r.name ?? "");
  });
  return ok.find((r) => [r.title, r.name, r.original_title, r.original_name].some((t) => want.includes(plain(t)))) ?? ok[0] ?? null;
}
const places = (list?: Provider[]) => (list ?? []).filter((x) => !/with ads$/i.test(x.provider_name)).slice(0, 8).map((x) => ({ name: x.provider_name, logo: x.logo_path ?? null }));

async function find(key: string, p: Pick, lang: string, country: string, where: boolean) {
  const [native, english, year, kind, level] = p;
  let hit: Hit | null = null;
  for (const query of new Set([native, english])) {
    hit = best((await ask(key, `/search/${kind}`, { query, language: TMDB_LANG[lang], include_adult: "false" })).data?.results ?? [], year, lang, [native, english]);
    if (hit) break;
  }
  if (!hit) return null;
  const film = { id: hit.id, kind, native, level, poster: hit.poster_path, backdrop: hit.backdrop_path ?? null, pop: hit.popularity ?? 0 };
  return where ? { ...film, ...(await more(key, kind, hit.id, lang, country)).extra } : film;
}

// Everything else about one title, in one question: its kind of story (genres and keywords), age rating, and where to watch it.
async function more(key: string, kind: Pick[3], id: number, lang: string, country: string) {
  const { status, data: d } = await ask(key, `/${kind}/${id}`, { language: TMDB_LANG[lang], append_to_response: `watch/providers,keywords,${kind === "tv" ? "content_ratings" : "release_dates"}` });
  if (status !== 200 || !d) throw new Error("no title");
  const here = d["watch/providers"]?.results?.[country];
  const ratings: string[] = kind === "tv"
    ? (d.content_ratings?.results ?? []).filter((x: { iso_3166_1: string }) => ["GB", "US"].includes(x.iso_3166_1)).map((x: { rating: string }) => x.rating)
    : (d.release_dates?.results ?? []).filter((x: { iso_3166_1: string }) => ["GB", "US"].includes(x.iso_3166_1)).flatMap((x: { release_dates: { certification: string }[] }) => x.release_dates.map((y) => y.certification));
  return { d, ratings: ratings.filter(Boolean), extra: {
    genres: (d.genres ?? []).map((g: { id: number }) => g.id),
    words: [...(d.keywords?.keywords ?? []), ...(d.keywords?.results ?? [])].slice(0, 30).map((k: { name: string }) => k.name),
    places: { stream: places(here?.flatrate), free: places([...(here?.free ?? []), ...(here?.ads ?? [])]), rent: places(here?.rent), buy: places(here?.buy) },
    watch: places(here?.flatrate).map((x) => x.name), watchLink: here?.link ?? null,
  } };
}

// Famous films people have often seen already. Checked by id, so the cover is always the right one.
const KNOWN: [number, string][] = [[11, "Star Wars"], [862, "Toy Story"], [109445, "Frozen"], [671, "Harry Potter and the Philosopher's Stone"], [8587, "The Lion King"], [150540, "Inside Out"], [808, "Shrek"], [9806, "The Incredibles"], [354912, "Coco"], [269149, "Zootopia"]];
const GROWN_UP = /^(18|R18|R|NC-17|TV-MA)$/i;

async function byId(key: string, kind: Pick[3], id: number, lang: string, country: string, english = "", rated = false) {
  const { d, ratings, extra } = await more(key, kind, id, lang, country);
  if (d.adult || !d.poster_path) return null;
  if (rated && (!ratings.length || ratings.some((x) => GROWN_UP.test(x)))) return null; // no rating we can read = not on the home page
  return { id, kind, native: d.title ?? d.name, english, level: null, original: d.original_language, year: Number(String(d.release_date ?? d.first_air_date ?? "").slice(0, 4)) || 0, poster: d.poster_path, backdrop: d.backdrop_path ?? null, pop: d.popularity ?? 0, ...extra };
}

async function trending(key: string, lang: string, country: string) {
  const lists = await Promise.all((["movie", "tv"] as const).map(async (kind) => {
    const r = await ask(key, `/discover/${kind}`, { with_original_language: lang, sort_by: "popularity.desc", include_adult: "false", "vote_count.gte": "20", watch_region: country, with_watch_monetization_types: "flatrate|free|ads", language: "en-GB" });
    return (r.data?.results ?? []).map((x: Hit) => ({ kind, id: x.id, pop: x.popularity ?? 0, english: x.title ?? x.name ?? "" }));
  }));
  const top = lists.flat().sort((a, b) => b.pop - a.pop).slice(0, 30);
  return (await each(top, 10, (x) => byId(key, x.kind, x.id, lang, country, x.english, true))).filter(Boolean).slice(0, 14);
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
  const id = /^\d{1,9}$/.test(q.get("id") ?? "") ? Number(q.get("id")) : 0, extra = q.get("trending") === "1" ? "trending" : q.get("known") === "1" ? "known" : "";
  if (!Object.hasOwn(TMDB_LANG, lang) || (!level && !grid && !extra && !id)) return json({ error: "Ask for a language we have, and beginner, intermediate or advanced." }, 400);
  const key = keys[answers.indexOf(200)];
  if (!key) return json({ error: "The TMDB key is missing or no longer works." }, 503);
  if (extra || id) {
    const films = extra === "trending" ? await trending(key, lang, country)
      : (await each<[number, string], unknown>(id ? [[id, ""]] : KNOWN, 10, ([n, e]) => byId(key, id && q.get("kind") === "tv" ? "tv" : "movie", n, lang, country, e))).filter(Boolean);
    return json({ lang, country, films }, 200, films.length ? "public, max-age=21600" : "no-store");
  }
  let list: Pick[];
  try { list = (await picks())[lang] ?? []; } catch { return json({ error: "The film list didn't load. Try again." }, 503); }
  const chosen = grid ? list : list.filter((p) => p[4] === level && p[5]);
  const films = (await each(chosen, 10, (p) => find(key, p, lang, country, !grid))).filter(Boolean);
  return json({ lang, country, films, missing: chosen.length - films.length }, 200, films.length ? "public, max-age=21600" : "no-store");
}

Deno.serve(handle);
