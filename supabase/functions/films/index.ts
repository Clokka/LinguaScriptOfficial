// Films and series for a learner's level, with covers from TMDB.
//   GET /functions/v1/films?lang=fr&level=beginner&country=GB
//   GET /functions/v1/films?check=1   -> does the saved TMDB key work? (never returns the key)
// The key stays on the server. Covers come from TMDB; "where to watch" comes from JustWatch through TMDB.
import { PICKS, type Pick } from "./picks.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (body: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": cache } });

type Hit = { id: number; original_language: string; adult?: boolean; poster_path: string | null; backdrop_path?: string | null; release_date?: string; first_air_date?: string };

// The secret may hold a short API key or the long read token, under any name with TMDB in it.
export function savedKeys(env = Deno.env.toObject()): string[] {
  return Object.entries(env).filter(([k, v]) => /tmdb/i.test(k) && v).map(([, v]) => v.trim());
}

async function ask(key: string, path: string, params: Record<string, string> = {}) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const long = key.startsWith("eyJ");
  if (!long) url.searchParams.set("api_key", key);
  const r = await fetch(url, { headers: long ? { Authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(8000) });
  return { status: r.status, data: await r.json().catch(() => null) };
}

const LEVEL: Record<string, Pick[4]> = { beginner: "b", intermediate: "i", advanced: "a" };
const TMDB_LANG: Record<string, string> = { ja: "ja-JP", fr: "fr-FR", en: "en-GB", zh: "zh-CN", it: "it-IT", pt: "pt-BR", ko: "ko-KR" };

// Only accept the right original language and a year close to ours: no cover is better than the wrong one.
function best(results: Hit[], p: Pick, lang: string): Hit | null {
  return results.find((r) => {
    const year = Number(String(r.release_date ?? r.first_air_date ?? "").slice(0, 4));
    return r.original_language === lang && !r.adult && !!r.poster_path && (!p[2] || Math.abs(year - p[2]) <= 1);
  }) ?? null;
}

async function find(key: string, p: Pick, lang: string, country: string) {
  const [native, english, year, kind, level] = p;
  let hit: Hit | null = null;
  for (const query of new Set([native, english])) {
    const { data } = await ask(key, `/search/${kind}`, { query, language: TMDB_LANG[lang], include_adult: "false" });
    hit = best(data?.results ?? [], p, lang);
    if (hit) break;
  }
  if (!hit) return null;
  const { data: where } = await ask(key, `/${kind}/${hit.id}/watch/providers`);
  const here = where?.results?.[country];
  return {
    id: hit.id, kind, native, english, year, level,
    poster: hit.poster_path, backdrop: hit.backdrop_path ?? null,
    free: [...(here?.free ?? []), ...(here?.ads ?? [])].map((x: { provider_name: string }) => x.provider_name).slice(0, 4),
    watch: (here?.flatrate ?? []).map((x: { provider_name: string }) => x.provider_name).slice(0, 4),
    watchLink: here?.link ?? null,
  };
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const q = new URL(req.url).searchParams;
  const keys = savedKeys();
  const answers = await Promise.all(keys.map((k) => ask(k, "/configuration").then((r) => r.status).catch(() => 0)));
  if (q.get("check")) return json({ saved: keys.length, works: answers.includes(200), answers });
  const lang = q.get("lang") ?? "", level = LEVEL[q.get("level") ?? ""];
  const country = /^[A-Z]{2}$/.test(q.get("country") ?? "") ? q.get("country")! : "GB";
  if (!Object.hasOwn(PICKS, lang) || !level) return json({ error: "Ask for a language we have, and beginner, intermediate or advanced." }, 400);
  const key = keys[answers.indexOf(200)];
  if (!key) return json({ error: "The TMDB key is missing or no longer works." }, 503);
  const found = await Promise.all(PICKS[lang].filter((p) => p[4] === level).map((p) => find(key, p, lang, country).catch(() => null)));
  const films = found.filter(Boolean);
  return json({ lang, country, films, missing: found.length - films.length }, 200, films.length ? "public, max-age=21600" : "no-store");
}

Deno.serve(handle);
