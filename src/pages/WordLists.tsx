// /lists: real word lists to browse and learn from, by level and by how often words are used. ?see=a1 opens one.
// Rowan's pick, 1 Jan 2027 ("Word lists, where 1" number 1). Optional: nobody has to open it to get their words.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check, ChevronLeft, Plus, Search, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Seo } from "@/components/Seo";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { WordTabs } from "@/components/WordTabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { baseWord, coerceDeckState, normalizeToken, type DeckState } from "@/lib/vocab";
import { getGuestWords } from "@/lib/guestWords";
import { ownName } from "@/lib/chameleonLevel";
import { MEANINGS, SIZES, LEVELS, chooseList, chosenList, hasCommon, levelsOf, listName, listsOf, loadList, meaningOf, saveWords, sendToCards, sourceOf, type ListId, type ListWord } from "@/lib/wordLists";
import "./discover.css";
import "./black.css";

const HEX: Record<DeckState, string> = { red: "#FF3B30", orange: "#FF8A00", green: "#34C759" };
const SAYS: Record<string, string> = { a1: "First words", a2: "Everyday words", b1: "Talking about most things", b2: "Films and news", c1: "Precise words", c2: "Rare words" };
const PAGE = 100, BAND = 50, STEP = 5;

export default function WordLists() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { speak, learningLanguage, setLearningLanguage, ready } = useLanguage();
  const [params, setParams] = useSearchParams();
  // ?lang= comes from our word list pages: the list they were reading decides the language.
  const asked = hasCommon(params.get("lang") ?? "") ? params.get("lang")! : "";
  const lang = (asked || learningLanguage || "fr").toLowerCase();
  const all = listsOf(lang), see = all.find((l) => l === params.get("see"));
  const [mine, setMine] = useState<Map<string, DeckState> | null>(null);
  const [words, setWords] = useState<ListWord[] | null>(null);
  const [from, setFrom] = useState<ListId>(chosenList(lang));
  const [q, setQ] = useState("");
  const [start, setStart] = useState(0);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState("");
  const [found, setFound] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!asked || authLoading || !ready) return;
    if (asked !== learningLanguage) setLearningLanguage(asked);
    else setParams((p) => { p.delete("lang"); return p; }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, authLoading, ready, learningLanguage]);

  const loadMine = useCallback(async () => {
    const m = new Map<string, DeckState>();
    if (!user) getGuestWords().filter((g) => g.language === lang).forEach((g) => m.set(normalizeToken(g.word), "red"));
    else for (let at = 0; ; at += 1000) {
      const { data, error } = await supabase.from("saved_words").select("word, state, lemma, is_inflected").eq("user_id", user.id).eq("language", lang).order("id").range(at, at + 999);
      if (error) { toast.error("Your own words didn’t load, so the colours may be missing."); break; }
      (data as { word: string; state: string; lemma: string | null; is_inflected: boolean | null }[]).forEach((w) => [w.word, baseWord(w)].forEach((x) => m.set(normalizeToken(x), coerceDeckState(w.state))));
      if (data.length < 1000) break;
    }
    setMine(m);
  }, [user, lang]);
  useEffect(() => { if (!authLoading) void loadMine(); }, [authLoading, loadMine]);
  useEffect(() => { setFrom(chosenList(lang)); setFound({}); }, [lang]);
  useEffect(() => {
    let on = true;
    setWords(null); setQ(""); setStart(0); setShown(PAGE); setOpen("");
    if (see) void loadList(lang, see).then((w) => on && setWords(w)).catch(() => on && setWords([]));
    window.scrollTo(0, 0);
    return () => { on = false; };
  }, [see, lang]);

  const state = (w: string) => mine?.get(normalizeToken(w));
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? (words ?? []).filter((x) => x.w.toLowerCase().includes(t) || x.m.toLowerCase().includes(t)) : (words ?? []).slice(start);
  }, [words, q, start]);
  const learnt = useMemo(() => (words ?? []).filter((x) => mine?.has(normalizeToken(x.w))).length, [words, mine]);
  const next = useMemo(() => (mine ? (words ?? []).slice(start).filter((x) => !mine.has(normalizeToken(x.w))).slice(0, STEP) : []), [words, mine, start]);

  const keep = async (xs: ListWord[], go: boolean) => {
    setBusy(go ? "next" : xs[0].w);
    const ok = await saveWords(xs, lang, user?.id);
    setBusy("");
    if (!ok) { toast.error(xs.length > 1 ? "Those words didn’t save. Please try again." : "That word didn’t save. Please try again."); return; }
    if (go) { sendToCards(xs.map((x) => x.w)); navigate("/flashcards?five=list"); return; }
    setMine((m) => new Map(m).set(normalizeToken(xs[0].w), "red"));
  };
  const look = async (x: ListWord) => {
    if (open === x.w) { setOpen(""); return; }
    setOpen(x.w);
    if (found[x.w] === undefined) { const m = await meaningOf(x, lang, user?.id); setFound((f) => ({ ...f, [x.w]: m })); }
  };
  const go = (id: ListId | null) => setParams(id ? { see: id } : {});

  const shell = (children: React.ReactNode) => (
    <div className="fh dk bk">
      <Seo title="Word lists" description="Words by level, and the words people use most." path="/lists" noindex />
      <main className="in">{children}</main>
      <FilmTabs />
    </div>
  );

  if (!see) return shell(<>
    <div className="hd"><h1>Your words</h1><FilmTopLinks /><Link className="pill" to="/profile?open=languages" translate="no">{ownName(lang)}</Link></div>
    <WordTabs />
    {!all.length ? <div className="cd"><h2>No list for <span translate="no">{ownName(lang)}</span> yet</h2><p className="sb">Save words from films and videos, and you’ll find them in Mine.</p><Link className="big" style={{ marginTop: 14 }} to="/discover">Find a film</Link></div> : <>
      <div className="cd ls"><label><span>My new words come from</span><em>{listName(from)}</em>
        <select aria-label="My new words come from" value={from} onChange={(e) => { const v = e.target.value as ListId; chooseList(lang, v); setFrom(v); toast(`New words come from ${listName(v)} now.`); }}>{all.map((l) => <option key={l} value={l}>{listName(l)}</option>)}</select></label></div>
      {hasCommon(lang) && <button className="cd wl-card" onClick={() => go("common")}><span><b>Most used</b><small>The words you hear most, in order</small></span></button>}
      {levelsOf(lang).length > 0 && <><h2 className="wl-h">By level</h2>
        <div className="wl-lv">{LEVELS.map((l, i) => levelsOf(lang).includes(l) && <button key={l} onClick={() => go(l)}><b>{l.toUpperCase()}</b><span>{SAYS[l]}</span><small>{SIZES[lang]?.[i]?.toLocaleString()} words</small></button>)}</div></>}
    </>}
  </>);

  const total = words?.length ?? 0;
  return shell(<>
    <div className="hd"><button className="pill bkb" aria-label="Back to lists" onClick={() => go(null)}><ChevronLeft aria-hidden /></button><h1>{listName(see)}</h1><FilmTopLinks /><Link className="pill" to="/profile?open=languages" translate="no">{ownName(lang)}</Link></div>
    {!words ? <p className="sb" role="status">Getting the words…</p> : !total ? <div className="cd" role="alert"><h2>This list didn’t load</h2><button className="pill" style={{ marginTop: 12 }} onClick={() => window.location.reload()}>Try again</button></div> : <>
      <section className="cd"><h2>{mine ? `${learnt.toLocaleString()} of ${total.toLocaleString()} words` : `${total.toLocaleString()} words`}</h2><p className="sb">{see === "common" ? "New, learning or known" : `${SAYS[see]}. New, learning or known`}</p>
        <div className="bar" style={{ margin: "12px 0 16px" }}><i style={{ width: `${(learnt / total) * 100}%` }} /></div>
        {next.length > 0 ? <><div className="wr" style={{ marginBottom: 14 }} translate="no">{next.map((x) => <span className="rg" key={x.w}>{x.w}</span>)}</div>
          <button className="big" disabled={!!busy} onClick={() => keep(next, true)}>{busy === "next" ? "Getting them ready…" : next.length === 1 ? "Learn this word" : `Learn the next ${next.length}`}</button></>
          : mine && <p className="sb">You have all of these already.</p>}</section>
      {see === "common" && !q && <div className="wl-band" role="group" aria-label="Start from">{Array.from({ length: Math.min(20, Math.ceil(total / BAND)) }, (_, i) => i * BAND).map((n) => <button key={n} className="pill" aria-pressed={start === n} onClick={() => { setStart(n); setShown(PAGE); }}>{n + 1} to {n + BAND}</button>)}</div>}
      <div className="find"><label className="pill"><Search aria-hidden /><input type="search" aria-label="Find a word" placeholder="Find a word" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} /></label></div>
      {list.length ? <ul className="cd wl wl-big">{list.slice(0, shown).map((x) => {
        const s = state(x.w), m = found[x.w] || x.m;
        return <li key={x.w}><small>{x.n}</small>
          <button className="wl-w" aria-expanded={open === x.w} onClick={() => look(x)}><b lang={lang} translate="no">{x.w}</b>{m ? <span className="sb">{m}</span> : open === x.w && <span className="sb">{found[x.w] === undefined ? "Finding the meaning…" : "No meaning yet"}</span>}</button>
          <button aria-label={`Hear ${x.w}`} onClick={() => speak(x.w, lang)}><Volume2 aria-hidden /></button>
          {s ? <span className="wl-on" style={{ background: HEX[s] }} title={{ red: "New", orange: "Learning", green: "Known" }[s]}><Check aria-hidden /></span>
            : <button className="wl-add" aria-label={`Add ${x.w}`} disabled={!mine || !!busy} onClick={() => keep([x], false)}><Plus aria-hidden /></button>}</li>; })}</ul>
        : <div className="cd"><h2>Nothing here</h2><p className="sb">Try another word.</p></div>}
      {list.length > shown && <button className="big wh" onClick={() => setShown((n) => n + PAGE)}>Show more</button>}
      <p className="sb wl-src">List: {sourceOf(lang, see)}. Meanings: {MEANINGS}</p></>}
  </>);
}
