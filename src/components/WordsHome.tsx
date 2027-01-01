// The Words page (/flashcards): three big decks, red, orange and green. Rowan's pick, 1 Jan 2027 ("big decks 1", number 1).
// Tap a deck to see its words (/vocabulary?deck=red), or its button to practise. Loading, deep links and the
// review itself stay in src/pages/Flashcards.tsx.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useTour } from "@/contexts/TourContext";
import { useDailyWordGoal } from "@/hooks/useDailyWordGoal";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { ScanPageButton } from "@/components/ScanPageButton";
import { Seo } from "@/components/Seo";
import { baseWord, isReviewDue, maxState, normalizeToken } from "@/lib/vocab";
import { dateInDays } from "@linguascript/core/review";
import { chosenList, loadList, saveWords, type ListWord } from "@/lib/wordLists";
import { WordTabs } from "@/components/WordTabs";
import { ownName } from "@/lib/chameleonLevel";
import type { SavedWord } from "@/pages/Flashcards";
import "@/pages/discover.css";
import "@/pages/black.css";

export type Deck = "red" | "orange" | "green";
export const DECKS: { id: Deck; name: string; verb: string }[] = [
  { id: "red", name: "New", verb: "Learn" }, { id: "orange", name: "Learning", verb: "Practise" }, { id: "green", name: "Known", verb: "Check" },
];
const inApp = typeof window !== "undefined" && "ReactNativeWebView" in window && /Android/i.test(navigator.userAgent);

/** What a deck's button practises now: today's new words, or the words whose day has come. */
function readyIn(deck: Deck, cards: SavedWord[], goal: number): SavedWord[] {
  const mine = cards.filter((c) => (c.state ?? "red") === deck).sort((a, b) => (a.next_review ?? "").localeCompare(b.next_review ?? ""));
  if (deck === "red") return mine.slice(0, Math.max(1, goal || 5));
  const today = dateInDays(0);
  return mine.filter((c) => (deck === "green" ? isReviewDue(c) : (c.next_review ?? "") <= today)).slice(0, 20);
}

export function WordsHome({ cards, lang, signedIn, loading, error, refresh, openDeck, startWith, gained }: {
  cards: SavedWord[]; lang: string; signedIn: boolean; loading: boolean; error: string | null;
  refresh: () => void; openDeck: (d: Deck) => void; startWith: (cards: SavedWord[]) => void; gained: Partial<Record<Deck, number>>;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { goal } = useDailyWordGoal(lang);
  const { active: touring } = useTour(); // in the tour a tap opens the card itself, and the "back" step goes to the films
  const [from, setFrom] = useState<ListWord[]>([]); // the list new words come from (picked on /lists)
  const [adding, setAdding] = useState(false);
  const list = chosenList(lang);
  useEffect(() => { let on = true; setFrom([]); loadList(lang, list).then((w) => on && setFrom(w)).catch(() => {}); return () => { on = false; }; }, [lang, list]);

  // "habite" and "habiter" count once, in the better of their colours, the same as on the deck's own page.
  const count = useMemo(() => {
    const m = new Map<string, Deck>();
    for (const c of cards) { const k = normalizeToken(baseWord(c)) || c.id, s = (c.state ?? "red") as Deck, had = m.get(k); m.set(k, had ? maxState(had, s) : s); }
    const n: Record<Deck, number> = { red: 0, orange: 0, green: 0 };
    m.forEach((s) => { n[s] += 1; });
    return n;
  }, [cards]);
  const ready = useMemo(() => Object.fromEntries(DECKS.map((d) => [d.id, readyIn(d.id, cards, goal)])) as Record<Deck, SavedWord[]>, [cards, goal]);
  const next = DECKS.find((d) => ready[d.id].length)?.id ?? "red"; // he stands on the deck that's up next
  const show = (d: Deck) => [...new Set([...ready[d], ...cards.filter((c) => (c.state ?? "red") === d).slice(0, 30)].map((c) => baseWord(c)))].filter((w) => w.length < 11).slice(0, 2);

  const have = useMemo(() => new Set(cards.flatMap((c) => [normalizeToken(c.word), normalizeToken(baseWord(c))])), [cards]);
  const fresh = useMemo(() => from.filter((w) => !have.has(normalizeToken(w.w))).slice(0, Math.max(3, Math.min(goal || 5, 10))), [from, have, goal]);
  const addNew = async () => {
    setAdding(true);
    if (!(await saveWords(fresh, lang, user?.id))) toast.error("Those words didn’t save. Please try again.");
    setAdding(false);
    refresh();
  };

  // ?go=red (the button on a deck's own page) starts that deck.
  const went = useRef(false);
  useEffect(() => {
    if (loading || went.current) return;
    const go = new URLSearchParams(window.location.search).get("go") as Deck | null;
    if (!go || !DECKS.some((d) => d.id === go)) return;
    went.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    if (ready[go].length) startWith(ready[go]); else if (count[go]) openDeck(go);
  }, [loading, ready, count, startWith, openDeck]);

  const open = (d: Deck) => (touring && count[d] ? openDeck(d) : navigate(`/vocabulary?deck=${d}`));
  return (
    <div className="fh dk bk">
      <Seo title="Your words" description="Your new, learning and known words." path="/flashcards" noindex />
      <main className="in wide">
        <div className="hd"><h1>Words</h1><FilmTopLinks /><Link className="pill" to={touring ? "/discover" : "/profile?open=languages"} translate="no" data-tour="page-back">{ownName(lang)}</Link></div>
        <WordTabs />
        {error && <div className="cd" role="alert"><h2>Your words didn’t load</h2><p className="sb">{error}</p><button className="pill" style={{ marginTop: 12 }} onClick={refresh}>Try again</button></div>}
        <div className="dks">
          {DECKS.map(({ id, name, verb }) => {
            const n = ready[id].length, up = gained[id] ?? 0;
            return <section key={id} className={`dck ${id}${next === id ? " up" : ""}`}>
              {next === id && <img className="him" src={`/pets/cham-${id}.webp`} alt="" />}
              <button className="all" data-tour={`deck-${id}`} onClick={() => open(id)} aria-label={`${name}, ${count[id]} words. See them all`} />
              <h2>{name}</h2>
              <p className="wds" translate="no">{!loading && show(id).map((w) => <span key={w}>{w}</span>)}</p>
              <b className="num">{loading ? "–" : count[id].toLocaleString()}{up > 0 && <i key={up}>+{up}</i>}</b>
              {loading ? <span />
                : n > 0 ? <button className="go" onClick={() => startWith(ready[id])}>{verb} {n}<ChevronRight aria-hidden /></button>
                : id === "red" && fresh.length > 0 ? <button className="go" disabled={adding} onClick={addNew}>{adding ? "Adding…" : `Add ${fresh.length} words`}</button>
                : <em>{count[id] ? "Done for today" : "Empty for now"}</em>}
            </section>;
          })}
        </div>
        <div className="cd ls">
          <Link to="/vocabulary"><span>All my words</span><em>{loading ? "" : (count.red + count.orange + count.green).toLocaleString()}</em></Link>
          <ScanPageButton onSaved={refresh} row />
          {inApp && <Link to="/overlay"><span>Chameleon overlay</span></Link>}
          {!signedIn && <Link to="/auth?mode=signup&next=/flashcards"><span>Keep my words</span><em>Free account</em></Link>}
        </div>
      </main>
      <FilmTabs />
    </div>
  );
}
