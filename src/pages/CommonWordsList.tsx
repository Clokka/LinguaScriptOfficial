// /list/fr-10, fr-50, fr-100, fr-1000: the most common words, 10 (or 5) a day, from an Instagram Story.
// Every % is counted (public/lists/fr-1000.json, from src/data/wordlists/fr.json). It says how often
// the words turn up in subtitles, never how much someone understands.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { track } from "@/lib/analytics";
import { getGuestWords, saveGuestWord } from "@/lib/guestWords";
import { LANGS } from "@/lib/filmPicks";
import { FREQ_LISTS } from "@/lib/wordLists";
import { normalizeToken } from "@/lib/vocab";
import { Seo } from "@/components/Seo";
import "./discover.css";
import "./goal.css";
import "./wordlist.css";

type Row = [word: string, meaning: string, share: number, rank: number];
const show = (w: string) => w.replace(/'/g, "’");
const today = () => new Date().toLocaleDateString("en-CA");
const Tick = () => <svg viewBox="0 0 24 24" role="img" aria-label="added"><path d="M5 13l5 5L19 7" /></svg>;

/** Words added today from this list, kept on this device so a reload shows the same ones. */
const readDay = (slug: string): string[] => {
  try { const d = JSON.parse(localStorage.getItem(`ls.list.${slug}`) || "null"); return d?.day === today() && Array.isArray(d.words) ? d.words : []; } catch { return []; }
};
const writeDay = (slug: string, words: string[]) => { try { localStorage.setItem(`ls.list.${slug}`, JSON.stringify({ day: today(), words })); } catch { /* private mode */ } };

function Curve({ rows, at }: { rows: Row[]; at: number }) {
  const { d, x, y } = useMemo(() => {
    const W = 300, H = 120, sums = [0];
    rows.forEach((r) => sums.push(sums[sums.length - 1] + r[2]));
    const X = (i: number) => 8 + (i / rows.length) * W, Y = (i: number) => 10 + H - sums[i] / 100 * H;
    const step = Math.max(1, Math.round(rows.length / 120)), pts: string[] = [];
    for (let i = 0; i <= rows.length; i += step) pts.push(`${X(i).toFixed(1)} ${Y(i).toFixed(1)}`);
    return { d: "M" + pts.join("L"), x: X(at), y: Y(at) };
  }, [rows, at]);
  return (
    <svg className="cv" viewBox="0 0 316 140" aria-hidden="true">
      {[0, 50, 100].map((v) => <path key={v} d={`M8 ${130 - v * 1.2}H308`} className="g" />)}
      <path d={d} className="l" /><circle cx={x} cy={y} r="7" />
    </svg>
  );
}

export default function CommonWordsList({ slug }: { slug: string }) {
  const { language, file, size, next } = FREQ_LISTS[slug];
  const { user, loading } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [have, setHave] = useState<Set<string> | null>(null);
  const [day, setDay] = useState<string[]>(() => readDay(slug));
  const [pace, setPace] = useState(10);
  const [more, setMore] = useState(false), [all, setAll] = useState(false);
  const [state, setState] = useState<"idle" | "adding" | "error" | "load">("idle");

  useEffect(() => {
    let off = false;
    fetch(file).then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d) => { if (!off) setRows((d.words as Row[]).slice(0, size)); })
      .catch(() => { if (!off) setState("load"); });
    return () => { off = true; };
  }, [file, size]);

  // The words they already have, in any colour.
  useEffect(() => {
    if (loading) return;
    let off = false;
    (async () => {
      const got = new Set<string>();
      if (!user) getGuestWords().filter((w) => w.language === language).forEach((w) => got.add(normalizeToken(w.word)));
      else for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("saved_words").select("word").eq("user_id", user.id).eq("language", language).order("id").range(from, from + 999);
        if (error) { if (!off) setState("load"); return; }
        data.forEach((r) => got.add(normalizeToken(r.word)));
        if (data.length < 1000) break;
      }
      if (!off) setHave(got);
    })();
    return () => { off = true; };
  }, [user, loading, language]);

  const ready = !!rows && !!have;
  const has = (r: Row) => !!have?.has(normalizeToken(r[0]));
  const mine = ready ? rows.filter(has) : [];
  const total = rows ? Math.round(rows.reduce((a, r) => a + r[2], 0)) : 0;
  const share = Math.round(mine.reduce((a, r) => a + r[2], 0));
  const doneToday = ready ? rows.filter((r) => day.includes(r[0]) && has(r)) : [];
  const fresh = ready ? rows.filter((r) => !has(r)).slice(0, size === 10 ? 10 : pace) : [];
  const finished = ready && fresh.length === 0;
  const resting = doneToday.length > 0 && !more && !finished;
  const list = resting || (finished && doneToday.length) ? doneToday : finished ? rows!.slice(0, 10) : fresh;

  const add = async () => {
    setState("adding");
    const words = fresh;
    if (user) {
      const { error } = await supabase.from("saved_words").upsert(
        words.map(([word, translation, , rank]) => ({
          user_id: user.id, word, translation, pronunciation: "", ipa: "", context: "", language, state: "red", frequency_rank: rank,
        })) as never,
        { onConflict: "user_id,word,language", ignoreDuplicates: true },
      );
      if (error) { setState("error"); return; }
    } else {
      [...words].reverse().forEach(([word, translation]) => saveGuestWord({ word, translation, pronunciation: "", ipa: "", context: "", language }));
      const kept = new Set(getGuestWords().map((w) => normalizeToken(w.word)));
      if (!words.every(([w]) => kept.has(normalizeToken(w)))) { setState("error"); return; }
    }
    track("word_list_added", { list: slug, language, words: words.length, signed_in: !!user, pace: size === 10 ? 10 : pace });
    const d = [...readDay(slug), ...words.map(([w]) => w)];
    writeDay(slug, d); setDay(d);
    setHave((old) => new Set([...(old ?? []), ...words.map(([w]) => normalizeToken(w))]));
    setMore(false); setState("idle");
    window.scrollTo(0, 0);
  };

  const n = fresh.length, name = size.toLocaleString("en-GB");
  return (
    <div className="fh gl wl">
      <Seo title={`The ${name} most common French words`} description={`Learn the ${name} most common French words, ${size === 10 ? "all in one go" : "10 a day"}. Free flashcards.`} path={`/list/${slug}`} />
      <header><Link to="/">LinguaScript</Link></header>
      <main>
        <p className="stp" translate="no">{LANGS[language as keyof typeof LANGS]}</p>
        <h1>The {name} most common words</h1>
        <p className="sb">{total ? `They make up ${total}% of the words in French subtitles.` : "Counted from French subtitles."}</p>

        <div aria-live="polite">
          {state === "load" && <p className="sum">This list didn’t load. Check your internet, then open it again.</p>}
          {state === "error" && <p className="sum">That didn’t save. Check your internet and try again.</p>}
          {(resting || finished) && (
            <section className="end2">
              <h2>{finished ? `You have all ${name}` : `${doneToday.length} added today`}</h2>
              {user ? (
                <><p>{finished ? "They’re in your flashcards." : "Practise them now. Come back tomorrow for more."}</p><Link className="go" to={`/flashcards?lang=${language}`}>Practise them</Link></>
              ) : (
                <>
                  <p>They’re saved on this phone. Make a free account to keep them.</p>
                  <Link className="go" to="/auth?mode=signup&next=/flashcards" onClick={() => track("cta_clicked", { place: "common_words" })}>Keep my words</Link>
                  <Link className="back" to="/flashcards">Practise first</Link>
                </>
              )}
            </section>
          )}
        </div>

        {ready && size > 10 && (
          <section className="cd pr">
            <p><b>{mine.length}</b> of {name} words<b className="pc">{share}%</b></p>
            <Curve rows={rows} at={mine.length} />
            <p className="sum">The share of words you’d know in subtitles. Not how much you’d understand.</p>
          </section>
        )}

        {ready && size > 10 && !resting && !finished && (
          <div className="mins" role="group" aria-label="Words a day">{[5, 10].map((p) => <button key={p} aria-pressed={pace === p} onClick={() => setPace(p)}>{p} a day</button>)}</div>
        )}

        {ready && (
          <ul className="cd ws">
            {list.map((r) => (
              <li key={r[0]}><b lang={language} translate="no">{show(r[0])}{has(r) && <Tick />}</b><span>{r[1]}</span></li>
            ))}
          </ul>
        )}
        {!ready && state !== "load" && <p className="sum">Loading…</p>}

        {ready && !resting && !finished && (
          <>
            <button className="go" onClick={add} disabled={state === "adding"}>{state === "adding" ? "Adding…" : size === 10 ? (n === 10 ? "Add these 10 words" : `Add the other ${n}`) : more ? `Add ${n} more` : `Add today’s ${n}`}</button>
            <p className="sum">Free. They go into your flashcards.</p>
          </>
        )}
        {resting && <button className="b2 wide" onClick={() => setMore(true)}>I want more today</button>}
        {finished && next && <Link className="b2 wide" to={`/list/${next}`}>Next: the top {FREQ_LISTS[next].size.toLocaleString("en-GB")}</Link>}

        {ready && size > 10 && (
          <section className="al">
            <button className="back" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Hide the list" : `See all ${name}`}</button>
            {all && <ol className="cd">{rows.map((r, i) => <li key={r[0]}><i>{i + 1}</i><b lang={language} translate="no">{show(r[0])}{has(r) && <Tick />}</b><span>{r[1]}</span></li>)}</ol>}
          </section>
        )}
        <p className="cr">Counted from film and TV subtitles: OpenSubtitles 2018, by <a href="https://github.com/hermitdave/FrequencyWords" target="_blank" rel="noopener noreferrer">FrequencyWords</a> (CC BY-SA 4.0). We took out names and swear words.</p>
      </main>
      <img className="cham" src="/brand/chameleon-side.webp" alt="" width={520} height={336} />
    </div>
  );
}
