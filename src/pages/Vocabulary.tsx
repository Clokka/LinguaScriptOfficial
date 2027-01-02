// /vocabulary: every word you've saved in this language. ?deck=red (orange, green) is one deck, with its colour on top.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, Search, Volume2 } from "lucide-react";
import { Seo } from "@/components/Seo";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { ExportWordsMenu } from "@/components/ExportWordsMenu";
import { ScanPageButton } from "@/components/ScanPageButton";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { DeckState, baseMeaning, baseWord, coerceDeckState, maxState, normalizeToken } from "@/lib/vocab";
import { getGuestWords } from "@/lib/guestWords";
import { getLanguageLabel } from "@/lib/languages";
import { isPlaceholderMeaning, translateWord } from "@/lib/browserTranslate";
import { ownName } from "@/lib/chameleonLevel";
import "./discover.css";
import "./black.css";

interface DeckWord {
  id: string;
  word: string;
  translation: string;
  state: DeckState;
  state_changed_at?: string | null;
  created_at?: string | null;
  context?: string | null;
  lemma?: string | null;
  lemma_translation?: string | null;
  is_inflected?: boolean | null;
}

/** Shows the base word once: "habite" and "habiter" are one row, in the better of their colours. */
function byBase(rows: DeckWord[]): DeckWord[] {
  const m = new Map<string, DeckWord>();
  for (const r of rows) {
    const w = { ...r, word: baseWord(r), translation: baseMeaning(r) }, k = normalizeToken(w.word) || w.id, had = m.get(k);
    if (had) had.state = maxState(had.state, w.state); else m.set(k, w);
  }
  return [...m.values()];
}

// The same three names and colours as the Words page. Green also holds the words we expect you to know
// from your level (seed_known_vocabulary), so films show them in green too.
const DECKS: [DeckState, string, string][] = [["red", "New", "#FF3B30"], ["orange", "Learning", "#FF8A00"], ["green", "Known", "#34C759"]];
const HEX = Object.fromEntries(DECKS.map(([k, , c]) => [k, c])) as Record<DeckState, string>;
const NAME = Object.fromEntries(DECKS.map(([k, t]) => [k, t])) as Record<DeckState, string>;
const ABOUT: Record<DeckState, string> = { red: "words you just saved", orange: "words you’re practising", green: "words you know" };
const PAGE = 120;
/** The line a word was saved in, when it is a whole, short one. */
const lineOf = (w: DeckWord) => { const t = (w.context || "").trim(); return /[.!?…»”"。！？]$/.test(t) && t.length <= 70 && t.length > w.word.length + 2 ? t : ""; };

export default function Vocabulary() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { speak, learningLanguage } = useLanguage();

  const [words, setWords] = useState<DeckWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [params] = useSearchParams();
  const filter = (DECKS.find(([k]) => k === params.get("deck"))?.[0] ?? "all") as "all" | DeckState;
  const [search, setSearch] = useState("");
  const tried = useRef(new Set<string>());
  const [nonce, setNonce] = useState(0);
  const [failed, setFailed] = useState(false);
  // Exact per-deck counts come back in one fast round trip, long before the
  // full word list (10k+ rows for seeded accounts) finishes paging in — so the
  // cards never flash "0" while the list loads.
  const [fastCounts, setFastCounts] = useState<Record<DeckState, number> | null>(null);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let alive = true;
    (async () => {
      const lang = learningLanguage || "fr";

      if (user) {
        Promise.all((["red", "orange", "green"] as DeckState[]).map((st) =>
          supabase.from("saved_words").select("id", { count: "exact", head: true })
            .eq("user_id", user.id).eq("language", lang).eq("state", st)
            .then(({ count }) => [st, count ?? 0] as const),
        )).then((pairs) => { if (alive) setFastCounts(Object.fromEntries(pairs) as Record<DeckState, number>); });
      }

      if (!user) {
        const guest = getGuestWords()
          .filter((g) => g.language === lang)
          .map<DeckWord>((g) => ({
            id: g.id,
            word: g.word,
            translation: g.translation,
            context: g.context,
            state: "red",
          }));
        if (alive) {
          setWords(guest);
          setLoading(false);
        }
        return;
      }
      // Unpaged, this silently truncated at PostgREST's 1000-row default —
      // easy to hit here specifically, since CEFR-level seeding
      // (seed_known_vocabulary) can pre-populate thousands of green words
      // for a single language in one shot, not just organic saves over time.
      const pageSize = 1000;
      let from = 0;
      const rows: DeckWord[] = [];
      while (true) {
        const { data, error } = await supabase
          .from("saved_words")
          .select("id, word, translation, state, state_changed_at, created_at, context, lemma, lemma_translation, is_inflected")
          .eq("user_id", user.id)
          .eq("language", lang)
          .order("created_at", { ascending: false }).order("id")
          .range(from, from + pageSize - 1);
        if (error) { if (alive && !rows.length) setFailed(true); break; }
        const batch = ((data as any[]) || []).map((w) => ({ ...w, state: coerceDeckState(w.state) })) as DeckWord[];
        rows.push(...batch);
        if (batch.length < pageSize) break;
        from += pageSize;
      }
      if (!alive) return;
      setWords(byBase(rows));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [user, learningLanguage, nonce]);

  const counts = useMemo(() => {
    const c: Record<DeckState, number> = { red: 0, orange: 0, green: 0 };
    for (const w of words) c[w.state] = (c[w.state] ?? 0) + 1;
    return loading && fastCounts ? fastCounts : c;
  }, [words, loading, fastCounts]);
  const countsReady = !loading || fastCounts != null;
  const total = counts.red + counts.orange + counts.green;
  useEffect(() => { setShown(PAGE); }, [filter, search]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return words.filter((w) => {
      if (filter !== "all" && w.state !== filter) return false;
      if (q && !w.word.toLowerCase().includes(q) && !(w.translation || "").toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [words, filter, search]);

  // A word saved without a meaning gets one when it's on the screen. A few at a time, each one only once.
  const [native, setNative] = useState("");
  useEffect(() => {
    if (!user) return;
    let on = true;
    supabase.from("profiles").select("native_language").eq("user_id", user.id).maybeSingle().then(({ data }) => { if (on) setNative(data?.native_language || "en"); });
    return () => { on = false; };
  }, [user]);
  useEffect(() => {
    const from = learningLanguage || "fr";
    if (!user || !native || native === from) return;
    const empty = filtered.slice(0, shown).filter((w) => isPlaceholderMeaning(w.translation, w.word) && !(w.translation || "").trim() && !tried.current.has(w.id)).slice(0, 10);
    if (!empty.length) return;
    empty.forEach((w) => tried.current.add(w.id));
    void (async () => {
      for (const w of empty) {
        try {
          const t = await translateWord((body) => supabase.functions.invoke("translate-word", { body }), w.word, "", from, native, { from: getLanguageLabel(from), to: getLanguageLabel(native) });
          if (isPlaceholderMeaning(t.translation, w.word)) continue;
          setWords((all) => all.map((x) => (x.id === w.id ? { ...x, translation: t.translation } : x)));
          await supabase.from("saved_words").update({ translation: t.translation }).eq("id", w.id).eq("user_id", user.id);
        } catch { /* it gets another go next time */ }
      }
    })();
  }, [filtered, shown, native, user, learningLanguage]);

  const lang = learningLanguage || "fr";
  const left = filtered.length - shown;

  return (
    <div className="fh dk bk">
      <Seo title="All my words" description="Every word you’ve saved." path="/vocabulary" noindex />
      <main className="in">
        {filter === "all" ? <div className="hd"><Link className="pill bkb" to="/flashcards" aria-label="Back to my decks"><ChevronLeft aria-hidden /></Link><h1>All my words</h1><FilmTopLinks /><Link className="pill" to="/profile?open=languages" translate="no">{ownName(lang)}</Link></div>
          : <header className={`dtop ${filter}`}><Link to="/flashcards" aria-label="Back to my decks"><ChevronLeft aria-hidden /></Link><h1>{NAME[filter]}</h1><b>{countsReady ? counts[filter].toLocaleString() : "–"}</b><p>{ABOUT[filter]}</p></header>}
        {filter !== "all" && counts[filter] > 0 && <button className="big" style={{ marginBottom: 18 }} onClick={() => navigate(`/flashcards?go=${filter}`)}>{{ red: "Learn", orange: "Practise", green: "Check" }[filter]}</button>}
        <div className="find">
          <label className="pill"><Search aria-hidden /><input type="search" aria-label="Find a word" placeholder="Find a word" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <ScanPageButton className="pill" plain onSaved={() => setNonce((n) => n + 1)} />
          <ExportWordsMenu className="pill" plain user={user} language={lang} filter={filter} />
        </div>
        {failed ? <div className="cd" role="alert"><h2>Your words didn’t load</h2><p className="sb">Check your internet, then try again.</p><button className="pill" style={{ marginTop: 12 }} onClick={() => { setFailed(false); setLoading(true); setNonce((n) => n + 1); }}>Try again</button></div>
          : loading ? <p className="sb" role="status">Getting your words…</p>
          : filtered.length === 0 ? <div className="cd"><h2>{search || filter !== "all" ? "Nothing here yet" : "No words yet"}</h2><p className="sb">{search ? "Try another word." : "Tap a word in a film or a video to save it, or pick some in Lists."}</p></div>
          : <>{filter === "all" && <p className="sb" style={{ margin: "0 2px 8px" }}>{total.toLocaleString()} words</p>}
            <ul className="cd wl">
              {filtered.slice(0, shown).map((w) => (
                <li key={w.id}>{filter === "all" && <i style={{ background: HEX[w.state] }} title={NAME[w.state]} />}
                  <div><b lang={lang} translate="no">{w.word}</b>{w.translation && <p className="sb">{w.translation}</p>}{lineOf(w) && <p className="ln" lang={lang} translate="no">{lineOf(w)}</p>}</div>
                  <button aria-label={`Hear ${w.word}`} onClick={() => speak(w.word, learningLanguage)}><Volume2 aria-hidden /></button></li>))}
            </ul>
            {left > 0 && <button className="big wh" onClick={() => setShown((n) => n + PAGE * 2)}>Show more ({left.toLocaleString()} left)</button>}</>}
      </main>
      <FilmTabs />
    </div>
  );
}
