// The Words page (/flashcards): the method in three steps. 1 learn the words, 2 see the words, 3 use the words.
// Loading, deep links and the review itself stay in src/pages/Flashcards.tsx.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTour } from "@/contexts/TourContext";
import { useDailyWordGoal } from "@/hooks/useDailyWordGoal";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { ScanPageButton } from "@/components/ScanPageButton";
import { Seo } from "@/components/Seo";
import { STORE_LINKS } from "@/components/landing/StoreBadges";
import { isReviewDue, normalizeToken } from "@/lib/vocab";
import { dateInDays } from "@linguascript/core/review";
import { saveGuestWord } from "@/lib/guestWords";
import { topWords, type TopWord } from "@/lib/filmCoverage";
import { askFor, bare, loadMine, nextPhrase, SCRIPT_LANGS, type MyScript } from "@/lib/linguaScriptBook";
import { tokenize } from "@/lib/pillars";
import { ownName } from "@/lib/chameleonLevel";
import type { SavedWord } from "@/pages/Flashcards";
import "@/pages/discover.css";
import "@/pages/black.css";

type Deck = "red" | "orange" | "green";
const FILMS = `${import.meta.env.VITE_SUPABASE_URL || "https://wxlvxkeqhdlknthmliql.supabase.co"}/functions/v1/films`;
const inApp = typeof window !== "undefined" && !!(window as any).ReactNativeWebView && /Android/i.test(navigator.userAgent);

/** One film picture for this language, kept for the visit. */
function useFilmPicture(lang: string) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let on = true;
    setSrc("");
    const key = `ls.words.film.${lang}`;
    const show = (p: string) => on && setSrc(/^\/[\w.-]+$/.test(p) ? `https://image.tmdb.org/t/p/w780${p}` : "");
    try { const k = sessionStorage.getItem(key); if (k) { show(k); return; } } catch { /* private window */ }
    fetch(`${FILMS}?lang=${lang}&country=GB&level=intermediate`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      const f = ((d?.films ?? []) as { backdrop?: string | null; pop?: number }[]).filter((x) => x.backdrop).sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0))[0];
      if (!f) return;
      try { sessionStorage.setItem(key, f.backdrop!); } catch { /* private window */ }
      show(f.backdrop!);
    }).catch(() => { /* the plain background stays */ });
    return () => { on = false; };
  }, [lang]);
  return [src, () => setSrc("")] as const;
}

export function WordsHome({ cards, counts, lang, signedIn, loading, error, refresh, openDeck, startWith }: {
  cards: SavedWord[]; counts: Record<Deck, number>; lang: string; signedIn: boolean; loading: boolean; error: string | null;
  refresh: () => void; openDeck: (d: Deck) => void; startWith: (cards: SavedWord[]) => void;
}) {
  const { user } = useAuth();
  const { goal } = useDailyWordGoal(lang);
  const { active: touring } = useTour(); // the tour's "back" step goes to the films
  const [top, setTop] = useState<TopWord[]>([]);
  const [mine, setMine] = useState<MyScript[]>([]);
  const [adding, setAdding] = useState(false);
  const [film, noFilm] = useFilmPicture(lang);
  useEffect(() => { let on = true; setTop([]); topWords(lang).then((w) => on && setTop(w)); return () => { on = false; }; }, [lang]);
  useEffect(() => { let on = true; setMine([]); if (SCRIPT_LANGS.includes(lang)) loadMine(user?.id, lang).then((m) => on && setMine(m)); return () => { on = false; }; }, [user, lang]);

  const today = dateInDays(0);
  const review = useMemo(() => cards.filter((c) => (c.state === "green" ? isReviewDue(c) : c.state === "orange" && (c.next_review ?? "") <= today)), [cards, today]);
  const fresh = useMemo(() => cards.filter((c) => (c.state ?? "red") === "red").slice(0, Math.max(1, goal || 5)), [cards, goal]);
  const queue = [...review.slice(0, 20), ...fresh];
  const have = useMemo(() => new Set(cards.map((c) => normalizeToken(c.word))), [cards]);
  const nextCommon = useMemo(() => top.filter((w) => !have.has(normalizeToken(w.w))).slice(0, Math.max(3, Math.min(goal || 5, 10))), [top, have, goal]);
  const chips = (queue.length ? [...fresh, ...review].map((c) => c.word) : nextCommon.map((w) => w.w)).filter((w) => w.length < 18).slice(0, 3);

  const addCommon = async () => {
    setAdding(true);
    if (user) {
      const { error: e } = await supabase.from("saved_words").upsert(nextCommon.map((w) => ({ user_id: user.id, word: w.w, language: lang, translation: w.m || "", ipa: "", pronunciation: "", context: "", state: "red" })) as any,
        { onConflict: "user_id,word,language", ignoreDuplicates: true });
      if (e) toast.error("Those words didn’t save. Please try again.");
    } else nextCommon.forEach((w) => saveGuestWord({ word: w.w, translation: w.m || "", pronunciation: "", ipa: "", context: "", language: lang }));
    setAdding(false);
    refresh();
  };

  // A line the learner saved a word from, or just the word.
  const line = useMemo(() => {
    for (const c of [...fresh, ...review, ...cards]) {
      const text = (c.context || "").trim(), at = text.toLowerCase().indexOf(c.word.toLowerCase());
      if (at >= 0 && text.length <= 48 && text.length > c.word.length + 2) return [text.slice(0, at), text.slice(at, at + c.word.length), text.slice(at + c.word.length)];
    }
    return chips[0] ? ["", chips[0], ""] : null;
  }, [cards, fresh, review, chips]);

  const next = useMemo(() => (SCRIPT_LANGS.includes(lang) ? nextPhrase(lang, have, new Set(mine.map((m) => m.phrase))) : undefined), [lang, have, mine]);
  const colour = (t: string) => {
    const w = tokenize(t).filter((x) => x.word && normalizeToken(x.text).length > 2);
    if (!w.length) return "";
    const s = w.map((x) => cards.find((c) => normalizeToken(c.word) === normalizeToken(x.text))?.state ?? "red");
    return s.includes("red") ? "red" : s.includes("orange") ? "orange" : "green";
  };
  const parts = next?.parts.map(([t]) => bare(t)) ?? [];

  return (
    <div className="fh dk bk">
      <Seo title="Your words" description="Learn the words, see the words, use the words." path="/flashcards" noindex />
      <main className="in wide">
        <div className="hd"><h1>Your words</h1><FilmTopLinks /><Link className="pill" to={touring ? "/discover" : "/profile"} translate="no" data-tour="page-back">{ownName(lang)}</Link></div>
        {top.length > 0 && <div className="mv" aria-hidden><div translate="no">{[0, 1].flatMap((n) => top.slice(0, 24).map((w) => <span key={`${n}${w.r}`}><small>#{w.r}</small> {w.w}</span>))}</div></div>}
        <div className="n3">
          {([["red", "New", "#FF6B61"], ["orange", "Learning", "#FF8A00"], ["green", "Known", "#34C759"]] as const).map(([d, t, c]) =>
            <button key={d} data-tour={`deck-${d}`} onClick={() => (counts[d] ? openDeck(d) : toast("No words here yet."))}><b style={{ color: c }}>{loading ? "–" : counts[d]}</b> {t}</button>)}
        </div>
        {error && <div className="cd" role="alert"><h2>Your words didn’t load</h2><p className="sb">{error}</p><button className="pill" style={{ marginTop: 12 }} onClick={refresh}>Try again</button></div>}
        <div className="steps">
          <section className="cd">
            <div className="st"><b className="w1">1</b><div><h2>Learn the words</h2><p className="sb">{loading ? "Getting your words…" : queue.length ? [fresh.length && `${fresh.length} new`, review.length && `${review.length} to review`].filter(Boolean).join(" and ") : cards.length ? "All done for today" : "Start with words people use every day"}</p></div></div>
            {!loading && chips.length > 0 && <div className="wr" style={{ marginBottom: 14 }} translate="no">{chips.map((w) => <span className="rg" key={w}>{w}</span>)}</div>}
            {queue.length ? <button className="big" onClick={() => startWith(queue)}>Start</button>
              : nextCommon.length ? <button className="big" disabled={loading || adding} onClick={addCommon}>{adding ? "Adding…" : `Add ${nextCommon.length} common words`}</button>
              : <Link className="big" to="/discover">Find words in a film</Link>}
          </section>
          <section className="cd">
            <div className="st"><b>2</b><div><h2>See the words</h2><p className="sb">{inApp ? "In films and in your other apps" : "In films and videos"}</p></div></div>
            <Link className="fm" to="/discover" aria-label="Find a film">{film && <img src={film} alt="" onError={noFilm} />}{line && <p translate="no">{line[0]}<b>{line[1]}</b>{line[2]}</p>}</Link>
            <div className="lb"><b>Films</b><a href={STORE_LINKS.chrome} target="_blank" rel="noopener noreferrer">Chrome extension</a></div>
            {inApp && chips[0] && <><Link className="ph" to="/overlay" translate="no">{chips.map((w, i) => <span key={w}><b style={{ background: ["#FF8A00", "#34C759", "#FF3B30"][i] }}>{w}</b> </span>)}<img src="/pets/cham-orange.webp" alt="" /></Link>
              <div className="lb"><b>Your phone</b><Link to="/overlay">Chameleon overlay</Link></div></>}
          </section>
          <section className="cd hot">
            <div className="st"><b className="w3">3</b><div><h2>Use the words</h2><p className="sb">Make your LinguaScript</p></div></div>
            {next ? <>
              <p className="sb" style={{ margin: "0 0 10px" }}><b translate="no" style={{ color: "#fff" }}>{askFor(next)[0]}</b></p>
              <div className="wr" translate="no">{parts.slice(0, -1).map((t, i) => <span className={`tl ${colour(t)}`} key={i}>{t}</span>)}<span className="gap" aria-hidden /></div>
              <p className="sb" style={{ margin: "10px 0 14px" }}>{next.en}</p>
              <Link className="big" to={`/build?lang=${lang}`}>Make it</Link>
            </> : <p className="sb" style={{ margin: 0 }}>LinguaScripts are ready in Français and Español for now.</p>}
          </section>
        </div>
        <div className="cd ls">
          <Link to="/vocabulary"><span>All my words</span><em>{cards.length}</em></Link>
          {next && <Link to={`/build?view=mine&lang=${lang}`}><span>My LinguaScripts</span><em>{mine.length}</em></Link>}
          <ScanPageButton onSaved={refresh} row />
          {!signedIn && <Link to="/auth?mode=signup&next=/flashcards"><span>Keep my words</span><em>Free account</em></Link>}
        </div>
      </main>
      <FilmTabs />
    </div>
  );
}
