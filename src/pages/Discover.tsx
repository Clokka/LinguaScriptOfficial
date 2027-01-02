// /discover: find a film or series at your level, and where to watch it.
// The list and levels are ours (public/brand/film-picks.json), covers and places come from the `films`
// edge function (TMDB, JustWatch), and the order comes from src/lib/filmPicks.ts.
// Your own videos live at /my-videos; languages are on /profile.
import { BetaNote, BetaTag } from "@/components/BetaTag";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTour } from "@/contexts/TourContext";
import { supabase } from "@/integrations/supabase/client";
import { track } from "@/lib/analytics";
import { Seo } from "@/components/Seo";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { HomeworkCard } from "@/components/HomeworkCard";
import { COUNTRIES, fits, FROM_HOBBY, HOME_LAND, isOn, LANGS, LEVELS, LIKES, onNow, rank, service, type Film, type Level, type Place, type Places } from "@/lib/filmPicks";
import "./discover.css";
import "./black.css";

const API = `${import.meta.env.VITE_SUPABASE_URL || "https://wxlvxkeqhdlknthmliql.supabase.co"}/functions/v1/films`;
const LEVEL_NAME: Record<Level, string> = { b: "beginner", i: "intermediate", a: "advanced" };
const COL = ["#1C2A5A", "#1B6B4A", "#8a4a2b", "#2f6f96"];
type Pick = [string, string, number, "tv" | "movie", Level, 0 | 1, string];
type Raw = { id: number; kind: "tv" | "movie"; native: string; english?: string; year?: number; poster?: string | null; backdrop?: string | null; pop?: number; genres?: number[]; words?: string[]; places?: Places; watchLink?: string | null; original?: string };

const FIRST: Record<string, string[]> = { fr: ["Le Petit Nicolas", "Lupin", "Kaamelott"], ja: ["しろくまカフェ", "君の名は。", "水曜どうでしょう"], en: ["Toy Story", "Inside Out", "Sherlock"], zh: ["熊出没", "你好，李焕英", "三体"], it: ["La Pimpa", "Benvenuti al Sud", "Il giovane favoloso"], pt: ["Turma da Mônica", "O Homem do Futuro", "Pôr do Sol"], ko: ["뽀롱뽀롱 뽀로로", "응답하라 1988", "공작"] };
const LISTEN: Record<string, string[]> = { "fr:Lupin": ["le voleur", "la police"], "fr:Le Petit Nicolas": ["l’école", "les amis"], "fr:Les Choristes": ["chanter", "la voix"], "fr:Kirikou et la Sorcière": ["petit", "le village"], "fr:La Famille Bélier": ["chanter", "la ferme"], "fr:Taxi": ["la voiture", "vite"], "fr:Populaire": ["le bureau", "gagner"], "fr:Tanguy": ["la maison", "partir"], "fr:Bienvenue chez les Ch'tis": ["le nord", "la pluie"], "fr:Kaamelott": ["le roi", "la table"], "en:Toy Story": ["friend", "toy"], "ja:君の名は。": ["名前", "夢"], "it:Benvenuti al Sud": ["il lavoro", "la famiglia"], "fr:movie:11": ["la force", "l’étoile"], "es:movie:11": ["la fuerza", "la estrella"], "de:movie:11": ["die Macht", "der Stern"], "it:movie:11": ["la forza", "la stella"], "pt:movie:11": ["a força", "a estrela"], "ja:movie:11": ["星", "父"], "en:movie:11": ["the force", "the star"] };
const SAY: Record<string, string> = { "fr:Lupin": "A clever thief in Paris. The pictures help you follow", "fr:Le Petit Nicolas": "Funny school stories. Everyday words", "fr:Les Choristes": "A teacher starts a choir. Clear songs", "fr:Taxi": "Fast cars in Marseille. Lots of everyday words", "fr:Kaamelott": "King Arthur, but silly. Fast jokes", "fr:Populaire": "The fastest typist in France", "fr:Tanguy": "He’s 28 and won’t move out", "fr:Bienvenue chez les Ch'tis": "A move to the rainy north. Listen for the accent" };

const read = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(`ls.films.${k}`) || "null") as T) ?? d; } catch { return d; } };
const list = (k: string) => { const v = read<unknown>(k, []); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; };
const has = (o: object, k: unknown): k is string => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
const image = (p: string | null | undefined, w: string) => (/^\/[\w.-]+$/.test(p || "") ? `https://image.tmdb.org/t/p/${w}${p}` : "");
const flip = (a: string[], k: string) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k].slice(-60));
const inCountry = (c: string) => `${c === "GB" || c === "US" ? "the " : ""}${COUNTRIES[c]}`;

function useKept<T>(key: string, first: () => T) {
  const [v, set] = useState<T>(first);
  useEffect(() => { try { localStorage.setItem(`ls.films.${key}`, JSON.stringify(v)); } catch { /* private window */ } }, [key, v]);
  return [v, set] as const;
}

function placeLink(name: string, f: Film): string {
  const q = encodeURIComponent(f.t);
  if (/^netflix/i.test(name)) return `https://www.netflix.com/search?q=${q}`;
  if (/^prime video|^amazon (prime )?video/i.test(name)) return `https://www.primevideo.com/search?phrase=${q}`;
  if (/^disney/i.test(name)) return `https://www.disneyplus.com/search?q=${q}`;
  if (/youtube/i.test(name)) return `https://www.youtube.com/results?search_query=${q}`;
  return /^https:\/\/www\.themoviedb\.org\//.test(f.watchLink || "") ? f.watchLink! : "";
}

function Poster({ f, onOpen }: { f: Film; onOpen?: (f: Film) => void }) {
  const src = image(f.poster, "w342"), [bad, setBad] = useState("");
  const inside = <><span lang="">{f.t}</span>{src && bad !== src && <img src={src} alt="" loading="lazy" onError={() => setBad(src)} />}</>;
  return onOpen
    ? <button className="po" style={{ background: f.c }} aria-label={f.t} data-t={f.key} translate="no" onClick={() => onOpen(f)}>{inside}</button>
    : <div className="po" style={{ background: f.c }} translate="no">{inside}</div>;
}

function Row({ title, sub, films, onOpen }: { title: ReactNode; sub?: string; films: Film[]; onOpen: (f: Film) => void }) {
  const box = useRef<HTMLDivElement>(null), [ends, setEnds] = useState([true, false]);
  const look = useCallback(() => { const r = box.current; if (r) setEnds([r.scrollLeft < 8, r.scrollLeft + r.clientWidth > r.scrollWidth - 8]); }, []);
  useEffect(look, [look, films.length]);
  // The order changes as answers arrive: always start from the best match.
  const first = films[0]?.key;
  useEffect(() => { const r = box.current; if (r) { r.scrollTo({ left: 0, behavior: "instant" }); look(); } }, [first, look]);
  if (!films.length) return null;
  const go = (n: number) => box.current?.scrollBy({ left: n * box.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="s1"><h2>{title}</h2>{sub && <p className="sub">{sub}</p>}
      <div className="wrap">
        {!ends[0] && <button className="ar l" aria-label="Back" onClick={() => go(-1)}>‹</button>}
        <div className="row" ref={box} onScroll={look}>{films.map((f) => <Poster key={f.key} f={f} onOpen={onOpen} />)}</div>
        {!ends[1] && <button className="ar r" aria-label="More" onClick={() => go(1)}>›</button>}
      </div>
    </section>
  );
}

export default function Discover() {
  const { user } = useAuth();
  const { learningLanguage } = useLanguage();
  const tour = useTour();
  const location = useLocation();
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const mine = (learningLanguage || "").toLowerCase();
  const [lang, setLang] = useState(() => { const l = q.get("lang"); return has(LANGS, l) ? l : has(LANGS, mine) ? mine : has(LANGS, read("lang", "")) ? read("lang", "fr") : "fr"; });
  const [level, setLevel] = useKept<Level>("level", () => has(LEVELS, q.get("level")) ? (q.get("level") as Level) : (has(LEVELS, read("level", "")) ? read<Level>("level", "i") : "i"));
  const [land, setLand] = useKept("land", () => { const c = read("land", ""), b = (navigator.language.split("-")[1] || "").toUpperCase(); return has(COUNTRIES, c) ? c : has(COUNTRIES, b) ? b : "GB"; });
  const [svc, setSvc] = useKept("service", () => { const v = read<unknown>("service", ""); return typeof v === "string" ? v.slice(0, 40) : ""; }); // "Disney+", or "" for all
  const [likes, setLikes] = useKept("likes", () => list("likes").filter((x) => has(LIKES, x)));
  const [saved, setSaved] = useKept("saved", () => list("saved"));
  const [opened, setOpened] = useKept("opened", () => list("opened"));
  const [hidden, setHidden] = useKept("hidden", () => list("hidden"));
  const [picks, setPicks] = useState<Record<string, Pick[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const [got, setGot] = useState<Record<string, Raw[]>>({}); // answers, by "country|language|question"
  const [one, setOne] = useState<Record<string, Raw>>({}); // one title, by "country|key"
  const [hero, setHero] = useState(() => (q.get("show") === "star-wars" ? `${has(LANGS, q.get("lang")) ? q.get("lang") : lang}:movie:11` : ""));
  const [openKey, setOpenKey] = useState("");
  const [all, setAll] = useState(false);
  const [noPlaces, setNoPlaces] = useState("");
  const asked = useRef(new Set<string>()), dialog = useRef<HTMLDialogElement>(null), touched = useRef(!!q.get("lang"));

  useEffect(() => { fetch("/brand/film-picks.json").then((r) => { if (!r.ok) throw 0; return r.json(); }).then(setPicks).catch(() => setFailed(true)); }, []);
  // The account's language arrives a moment after the page: follow it, unless you already chose one here.
  useEffect(() => { if (!touched.current && has(LANGS, mine)) setLang(mine); }, [mine]);
  // First visit when signed in: start from the level and hobby you gave when you joined.
  useEffect(() => {
    if (!user || localStorage.getItem("ls.films.seeded")) return;
    supabase.from("profiles").select("cef_level, interests").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      const p = data as { cef_level?: string | null; interests?: string[] | null } | null;
      if (!p) return;
      try { localStorage.setItem("ls.films.seeded", "1"); } catch { /* private window */ }
      const c = (p.cef_level || "").toUpperCase()[0];
      if (c) setLevel(c === "B" && !/below/i.test(p.cef_level!) ? "i" : c === "C" ? "a" : "b");
      const h = FROM_HOBBY[p.interests?.[0] ?? ""];
      if (h) setLikes((x) => (x.length ? x : [h]));
    });
  }, [user, setLevel, setLikes]);

  const ask = useCallback(async (l: string, c: string, what: string) => {
    const k = `${c}|${l}|${what}`;
    if (asked.current.has(k)) return;
    asked.current.add(k);
    try {
      const r = await fetch(`${API}?lang=${l}&country=${c}&${what}`);
      if (!r.ok) throw 0;
      const d = await r.json();
      setGot((g) => ({ ...g, [k]: d.films ?? [] }));
    } catch { asked.current.delete(k); setGot((g) => ({ ...g, [k]: g[k] ?? [] })); }
  }, []);
  useEffect(() => {
    let on = true;
    (async () => {
      const levels = picks?.[lang] ? [level, ...(["b", "i", "a"] as Level[]).filter((x) => x !== level)] : [];
      await Promise.all([ask(lang, land, "known=1"), levels[0] && ask(lang, land, `level=${LEVEL_NAME[levels[0]]}`)]);
      if (on) await ask(lang, land, "trending=1");
      for (const l of levels.slice(1)) if (on) await ask(lang, land, `level=${LEVEL_NAME[l]}`);
    })();
    return () => { on = false; };
  }, [picks, lang, land, level, ask]);
  useEffect(() => { if (all) void ask(lang, land, "grid=1"); }, [all, lang, land, ask]);
  // You chose a service: also ask what it has where the language is from, for the "Only in France" row.
  const home = svc && HOME_LAND[lang] !== land ? HOME_LAND[lang] : undefined;
  useEffect(() => {
    if (!home) return;
    let on = true;
    (async () => { for (const what of ["trending=1", "known=1", `level=${LEVEL_NAME[level]}`]) if (on) await ask(lang, home, what); })();
    return () => { on = false; };
  }, [home, lang, level, ask]);

  // Every title we know about in this language, by one key.
  const { fifty, known, trend, by, abroad } = useMemo(() => {
    const at = (what: string) => got[`${land}|${lang}|${what}`] ?? [];
    const live = new Map([...at("grid=1"), ...at("level=beginner"), ...at("level=intermediate"), ...at("level=advanced")].map((r) => [r.native, r]));
    const add = (f: Film): Film => { const x = one[`${land}|${f.key}`]; return x ? { ...f, id: x.id, poster: f.poster || x.poster, backdrop: f.backdrop || x.backdrop, places: x.places, watchLink: x.watchLink, genres: x.genres, words: x.words } : f; };
    const fifty = (picks?.[lang] ?? []).map(([t, e, y, k, l, home, w], i): Film => { const r = live.get(t); return add({ key: `${lang}:${t}`, t, e, y, k, l, home, w, c: COL[i % 4], id: r?.id, poster: r?.poster, backdrop: r?.backdrop, pop: r?.pop, genres: r?.genres, words: r?.words, places: r?.places, watchLink: r?.watchLink }); });
    const other = (rows: Raw[], from: "known" | "trend") => rows.map((r, i): Film => add({ ...r, key: `${lang}:${r.kind}:${r.id}`, t: r.native, e: r.english, y: r.year, k: r.kind, l: null, from, c: COL[i % 4] }));
    const known = other(at("known=1"), "known"), trend = other(at("trending=1"), "trend");
    const away = home ? [["trend", "trending=1"], ["known", "known=1"]].flatMap(([from, what]) => (got[`${home}|${lang}|${what}`] ?? []).map((r, i): Film => ({ ...r, key: `${lang}:${r.kind}:${r.id}`, t: r.native, e: r.english, y: r.year, k: r.kind, l: null, from: from as "known" | "trend", c: COL[i % 4] }))) : [];
    const picked = home ? Object.values(LEVEL_NAME).flatMap((n) => got[`${home}|${lang}|level=${n}`] ?? []).map((r) => ({ key: `${lang}:${r.native}`, places: r.places })) : [];
    // Its places are the other country's, so the pop-up has to look up yours: leave them out here.
    const by = Object.fromEntries([...away.map((f) => add({ ...f, places: undefined, watchLink: undefined })), ...trend, ...known, ...fifty].map((f) => [f.key, f])) as Record<string, Film>;
    const abroad = [...away, ...picked].filter((f) => isOn(f as Film, svc)).map((f) => f.key).filter((k, i, a) => a.indexOf(k) === i && by[k] && !isOn(by[k], svc));
    return { fifty, known, trend, by, abroad };
  }, [picks, got, one, lang, land, home, svc]);

  const signals = useMemo(() => ({ likes, saved, opened, hidden }), [likes, saved, opened, hidden]);
  const at = (l: Level) => rank(fifty.filter((f) => f.home && f.l === l), by, signals);
  const me = fifty.length ? at(level) : rank([...known, ...trend], by, signals);
  const show = (f: Film) => !hidden.includes(f.key);
  const usual = !likes.length ? fifty.find((f) => f.t === FIRST[lang]?.["bia".indexOf(level)] && show(f)) : undefined;
  // The services that have something here: the big three first, then the ones with the most films.
  const everything = useMemo(() => [...fifty, ...known, ...trend].filter((f, i, a) => a.findIndex((x) => x.key === f.key || (!!x.id && x.id === f.id && x.k === f.k)) === i), [fifty, known, trend]);
  const services = useMemo(() => {
    const n: Record<string, number> = {};
    for (const f of everything) for (const x of new Set(onNow(f).map((p) => service(p.name)))) if (x) n[x] = (n[x] ?? 0) + 1;
    const big = ["Netflix", "Disney+", "Prime Video"].filter((x) => n[x]);
    return [...big, ...Object.keys(n).filter((x) => !big.includes(x) && n[x] > 1).sort((a, b) => n[b] - n[a])].slice(0, 9);
  }, [everything]);
  const onIt = svc ? [...rank(everything.filter((f) => f.l === level && isOn(f, svc)), by, signals), ...rank(everything.filter((f) => f.l !== level && isOn(f, svc)), by, signals)].filter(show) : [];
  const waiting = ["known=1", "trending=1"].some((x) => !got[`${land}|${lang}|${x}`]);
  const h: Film | undefined = by[hero] ?? onIt[0] ?? usual ?? me[0];
  const n = "bia".indexOf(level), easier = "bia"[n - 1] as Level | undefined, harder = "bia"[n + 1] as Level | undefined;
  const mineList = saved.map((k) => by[k]).filter(Boolean);

  const say = (f: Film) => f.from === "known" ? (f.original === lang ? "A film many people know" : `${f.e}. Now hear it in ${LANGS[lang]}`)
    : f.from === "trend" ? `${f.e && f.e !== f.t ? `${f.e}. ` : ""}We don’t know how hard it is yet`
    : SAY[f.key] ?? (f.e && f.e.toLowerCase() !== f.t.toLowerCase() ? `${f.e}. ${f.w}` : f.w);
  const why = (f: Film) => { const m = fits(f).find((x) => likes.includes(x)); return m ? `You like ${LIKES[m][0].toLowerCase()}` : f.from === "known" ? "You may know the story" : f.from === "trend" ? "Popular now" : ""; };

  const about = (f: Film) => ({ film: f.e || f.t, language: LANGS[lang], level: f.l ? LEVELS[f.l] : "not checked", list: f.from ?? "our list" });
  const open = (f: Film) => { setOpenKey(f.key); setNoPlaces(""); setOpened((o) => (o.includes(f.key) ? o : [...o, f.key].slice(-60))); track("film_opened", about(f)); };
  const keep = (f: Film) => { if (!saved.includes(f.key)) track("film_saved", about(f)); setSaved((s) => flip(s, f.key)); };
  const top = () => window.scrollTo({ top: 0, behavior: "smooth" });
  const f = by[openKey];
  useEffect(() => { const d = dialog.current; if (!d) return; if (f && !d.open) d.showModal(); if (!f && d.open) d.close(); }, [f]);
  // A title from the full list, or a new country: ask about that one title.
  const need = f && !f.places ? f.key : "";
  useEffect(() => {
    if (!need) return;
    const film = by[need], c = land;
    let on = true;
    (async () => {
      let id = film.id;
      if (!id) { // the full list knows the numbers
        const r = await fetch(`${API}?lang=${lang}&country=${c}&grid=1`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        id = (r?.films as Raw[] | undefined)?.find((x) => x.native === film.t)?.id;
      }
      const d = id ? await fetch(`${API}?lang=${lang}&country=${c}&id=${id}&kind=${film.k}`).then((x) => (x.ok ? x.json() : null)).catch(() => null) : null;
      if (!on) return;
      const r = d?.films?.[0] as Raw | undefined;
      if (r) setOne((o) => ({ ...o, [`${c}|${need}`]: r })); else setNoPlaces(need);
    })();
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [need, land, lang]);

  // Links that ask for a tab, and the guided tour, still open the page those live on.
  if (tour.active || new URLSearchParams(location.search).has("tab") || (location.state as { tab?: string } | null)?.tab)
    return <Navigate to={`/my-videos/more${location.search}`} state={location.state} replace />;

  const signup = "/auth?mode=signup";
  const land_ = (id: string) => <select id={id} aria-label="Your country" value={land} onChange={(e) => { setLand(e.target.value); setHero(""); }}>{Object.entries(COUNTRIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>;
  const chip = (x: Place, film: Film, how: string) => {
    const to = placeLink(x.name, film), logo = image(x.logo, "w92"), inside = <>{logo && <img src={logo} alt="" />}{x.name}</>;
    return to ? <a key={x.name} href={to} target="_blank" rel="noopener noreferrer" onClick={() => track("film_place_clicked", { ...about(film), place: x.name, how, country: COUNTRIES[land] })}>{inside}</a> : <span key={x.name}>{inside}</span>;
  };
  const back = h && image(h.backdrop || h.poster, "w1280");

  return (
    <div className="fh dk">
      <Seo title="Films and series at your level" description="Pick a language and a level, and see which films and series to watch, and where." path="/discover" />
      <header className="nav"><Link to="/" className="logo"><span translate="no">Lingua<i>Script</i></span><BetaTag className="!ml-2 align-middle max-[899px]:!ml-0 max-[899px]:block max-[899px]:w-fit" /></Link>{user && <FilmTopLinks />}
        <select aria-label="Language you’re learning" value={lang} translate="no" onChange={(e) => { touched.current = true; setLang(e.target.value); try { localStorage.setItem("ls.films.lang", JSON.stringify(e.target.value)); } catch { /* private window */ } setHero(""); setAll(false); track("film_taste_changed", { language: LANGS[e.target.value] }); }}>
          {Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {!user && <Link className="cta" to={signup}>Start free</Link>}
      </header>
      <main>
        {h ? (
          <section className="ban" key={h.key}>
            {back && <img src={back} alt="" className="bg" />}
            <div className="why">{h.l && <span className="tag">{LEVELS[h.l]}</span>}{why(h) && <span className="tag t2">{why(h)}</span>}</div>
            <h1 lang={lang} translate="no">{h.t}</h1><p className="s">{say(h)}.</p>
            {LISTEN[h.key] && <div className="w"><span>Listen for</span>{LISTEN[h.key].map((x) => <b key={x} lang={lang} translate="no">{x}</b>)}</div>}
            {onNow(h).length > 0 && <div className="on"><span>In {inCountry(land)}, on</span>{onNow(h).slice(0, 4).map((x) => (image(x.logo, "w92") ? <img key={x.name} src={image(x.logo, "w92")} alt={x.name} title={x.name} /> : <span key={x.name}>{x.name}</span>))}</div>}
            <div className="bt"><button className="go" onClick={() => open(h)}>Where to watch</button><button className="b2" aria-pressed={saved.includes(h.key)} onClick={() => keep(h)}>{saved.includes(h.key) ? "Saved" : "Save"}</button></div>
          </section>
        ) : <section className="ban"><h1>{failed ? "The films didn’t load" : "Finding films…"}</h1>{failed && <p className="s">Check your internet, then try again.</p>}</section>}

        {fifty.length > 0 && <div className="tabs" role="group" aria-label="Your level">
          {(Object.keys(LEVELS) as Level[]).map((l) => <button key={l} aria-pressed={l === level} onClick={() => { setLevel(l); setHero(""); track("film_taste_changed", { level: LEVELS[l] }); }}>{LEVELS[l]}</button>)}
          <button className="any" onClick={() => { const o = (onIt.length ? onIt : me).filter((x) => x.key !== h?.key); if (o.length) { setHero(o[Math.floor(Math.random() * o.length)].key); top(); } }}>Surprise me</button></div>}
        {(services.length > 0 || svc) && <><div className="svc"><b>Where do you watch?</b>{land_("land-top")}</div><div className="likes" role="group" aria-label="Where you watch">
          {[...new Set([...services, ...(svc ? [svc] : [])])].map((x) => <button key={x} aria-pressed={svc === x} translate="no" onClick={() => { if (svc !== x) track("film_taste_changed", { service: x, country: COUNTRIES[land] }); setSvc(svc === x ? "" : x); setHero(""); }}>{x}</button>)}</div></>}
        <div className="likes" role="group" aria-label="What you like"><b>I like</b>
          {Object.entries(LIKES).map(([k, v]) => <button key={k} aria-pressed={likes.includes(k)} onClick={() => { if (!likes.includes(k)) track("film_taste_changed", { likes: v[0] }); setLikes((x) => flip(x, k).slice(-3)); setHero(""); }}>{v[0]}</button>)}</div>
        {user && <div className="hw"><HomeworkCard /></div>}

        {svc && (onIt.length > 0
          ? <Row title={<><span translate="no">{svc}</span> in {inCountry(land)}</>} films={onIt} onOpen={open} sub={`Look for ${LANGS[lang]} in the audio menu`} />
          : <p className="say">{waiting ? "Looking…" : `We can’t find anything on ${svc} in ${inCountry(land)} yet. Try another one.`}</p>)}
        {svc && home && <Row title={`Only in ${inCountry(home)}`} films={abroad.map((k) => by[k]).filter(show)} onOpen={open} sub={`These are on ${svc} there, not in ${inCountry(land)}`} />}
        <Row title="For you" films={me} onOpen={open} sub={`${fifty.length ? `${LEVELS[level]}, ` : ""}${likes.length ? `with ${likes.map((x) => LIKES[x][0].toLowerCase()).join(" and ")} first` : "most popular first"}`} />
        <Row title="My list" films={mineList} onOpen={open} />
        <Row title={<>Films you may know, in <span translate="no">{LANGS[lang]}</span></>} films={known.filter(show)} onOpen={open} sub="You know the story, so it’s easier to follow" />
        <Row title={<>Popular now in <span translate="no">{LANGS[lang]}</span></>} films={trend.filter(show)} onOpen={open} sub="We don’t know how hard these are yet" />
        {harder && fifty.length > 0 && <Row title="A bit harder" films={at(harder)} onOpen={open} />}
        {easier && fifty.length > 0 && <Row title="Easier" films={at(easier)} onOpen={open} />}
        {fifty.length > 0 && <button className="b2 all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Hide the full list" : `See all ${fifty.length} in ${LANGS[lang]}`}</button>}
        {all && (Object.keys(LEVELS) as Level[]).map((l) => <section key={l}><h3 className="lv">{LEVELS[l]}</h3><div className="grid">{fifty.filter((x) => x.l === l).map((x) => <Poster key={x.key} f={x} onOpen={open} />)}</div></section>)}

        {user
          ? <section className="end"><div><h2>Your own videos</h2><p>Carry on with a video, or add one from YouTube.</p></div><Link className="b2" to="/my-videos">My videos</Link></section>
          : <section className="end"><div><h2>Save the words you hear</h2><p>Free. They turn into flashcards.</p></div><Link className="b2" to={signup}>Start free</Link></section>}
        <BetaNote className="mt-8" />
        <p className="cr">Covers from TMDB. Where to watch from JustWatch.<br />LinguaScript isn’t endorsed or certified by TMDB.</p>
      </main>

      <dialog ref={dialog} aria-label="About this title" onClose={() => setOpenKey("")} onClick={(e) => { if (e.target === e.currentTarget) setOpenKey(""); }}>
        {f && <><button className="x" aria-label="Close" onClick={() => setOpenKey("")}>×</button><div className="dl">
          <div className="dh"><Poster f={f} /><div className="tx"><h2 lang={lang} translate="no">{f.t}</h2><p className="q">{say(f)}.</p><p>{[f.l && LEVELS[f.l], f.k === "tv" ? "Series" : "Film", f.y].filter(Boolean).join(" · ")}</p>{(f.home === 0 || f.key === "fr:Lupin") && <p className="q">Check the age rating.</p>}</div></div>
          <label className="land">Where to watch in {land_("land")}</label>
          {home && abroad.includes(f.key) && <p className="q">It’s on {svc} in {inCountry(home)}.</p>}
          {f.original && f.original !== lang && !(lang === "zh" && f.original === "cn") && <p className="q">Look for {LANGS[lang]} in the audio menu. Not every service has it.</p>}
          {f.places ? ((["stream", "free", "rent", "buy"] as const).some((k) => f.places![k]?.length)
            ? ([["Watch with a plan", "stream"], ["Free", "free"], ["Rent", "rent"], ["Buy", "buy"]] as const).map(([t, k]) => f.places![k]?.length ? <div className="pl" key={k}><h3>{t}</h3><div>{f.places![k].map((x) => chip(x, f, t))}</div></div> : null)
            : <p className="pl">We can’t find it in {inCountry(land)} right now.</p>)
            : <p className="pl">{noPlaces === f.key ? "We can’t check the places right now. Try again later." : "Looking for places to watch…"}</p>}
          <div className="bt"><button className="go" onClick={() => keep(f)}>{saved.includes(f.key) ? "Saved" : "Save"}</button><button className="b2" onClick={() => { setHero(f.key); setOpenKey(""); top(); }}>Show it big</button><button className="b3" onClick={() => { setHidden((x) => [...x.filter((y) => y !== f.key), f.key].slice(-60)); setSaved((s) => s.filter((x) => x !== f.key)); if (hero === f.key) setHero(""); track("film_hidden", about(f)); setOpenKey(""); }}>Not for me</button></div>
          <p className="q sm">Places from JustWatch. They can change.</p></div></>}
      </dialog>
      {user && <FilmTabs />}
    </div>
  );
}
