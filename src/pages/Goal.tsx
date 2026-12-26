// /goal: "Why are you learning?" 4 quick questions, then a small study plan with things to use.
// Opened from Instagram Stories (/ig/goal, /ig/speak, /ig/trip, /ig/exam). No sign-in needed.
// The answers live in the address, so a plan can be saved or sent. The words are in src/lib/goalPlan.ts.
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { track } from "@/lib/analytics";
import { Seo } from "@/components/Seo";
import { LANGS, LEVELS, type Level } from "@/lib/filmPicks";
import { DELF, FIRST_LINE, GOALS, HOW, LETTERS, LEVEL_Q, MINUTES, PAPERS, READING, TIMES, WORD_LIST, WORDS_A_DAY, type Goal, type Time } from "@/lib/goalPlan";
import "./discover.css";
import "./goal.css";

const has = <T extends object>(o: T, k: string | null): k is Extract<keyof T, string> => !!k && Object.prototype.hasOwnProperty.call(o, k);
type Pick = [string, string, number, string, Level, 0 | 1, string];

export default function GoalPage() {
  const { user } = useAuth();
  const [q, setQ] = useSearchParams();
  const g = has(GOALS, q.get("g")) ? (q.get("g") as Goal) : null, lang = has(LANGS, q.get("lang")) ? q.get("lang")! : null;
  const lv = has(LEVEL_Q, q.get("lv")) ? (q.get("lv") as Level) : null, t = has(TIMES, q.get("t")) ? (q.get("t") as Time) : null;
  const [min, setMin] = useState(10), [said, setSaid] = useState(""), [films, setFilms] = useState<Pick[]>([]);
  const head = useRef<HTMLHeadingElement>(null), moved = useRef(false);
  const step = !g ? 1 : !lang ? 2 : !lv ? 3 : !t ? 4 : 5;

  const set = (k: string, v: string | null) => {
    moved.current = true;
    setQ((old) => { const n = new URLSearchParams(old); if (v) n.set(k, v); else n.delete(k); return n; });
  };
  useEffect(() => { if (moved.current) { window.scrollTo(0, 0); head.current?.focus({ preventScroll: true }); } }, [step]);
  useEffect(() => { if (g && lang && lv && t) track("goal_plan_made", { goal: g, language: lang, level: LEVELS[lv], time: t }); }, [g, lang, lv, t]);
  useEffect(() => {
    if (!lang || !lv) return;
    let off = false; setFilms([]);
    fetch("/brand/film-picks.json").then((r) => r.json()).then((d) => { if (!off) setFilms(((d?.[lang] ?? []) as Pick[]).filter((f) => f[4] === lv && f[5] === 1).slice(0, 3)); }).catch(() => { /* the films link still works */ });
    return () => { off = true; };
  }, [lang, lv]);

  const send = async () => {
    const url = window.location.href, text = "My language plan";
    track("goal_plan_shared", {});
    if (navigator.share) { try { await navigator.share({ title: text, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); setSaid("Copied. Paste it somewhere safe."); } catch { setSaid("Copy the address at the top of this page."); }
  };

  const ask = (title: string, k: string, opts: [string, string][], sub?: string) => (
    <section className="qs">
      <p className="stp">{step} of 4</p>
      <h1 ref={head} tabIndex={-1}>{title}</h1>{sub && <p className="sb">{sub}</p>}
      <div className={`opts ${k}`}>{opts.map(([v, l]) => <button key={v} translate={k === "lang" ? "no" : undefined} onClick={() => set(k, v)}>{l}</button>)}</div>
      {step > 1 && <button className="back" onClick={() => set(step === 2 ? "g" : step === 3 ? "lang" : "lv", null)}>Back</button>}
    </section>
  );

  let body;
  if (step === 1) body = ask("Why are you learning a language?", "g", Object.entries(GOALS).map(([k, v]) => [k, v.q]), "Pick the closest one. We’ll make you a small plan.");
  else if (step === 2) body = ask("Which language?", "lang", Object.entries(LANGS));
  else if (step === 3) body = ask("How much do you know?", "lv", Object.entries(LEVEL_Q));
  else if (step === 4) body = ask(g === "travel" ? "When’s your trip?" : g === "test" ? "When’s your test?" : "How long have you got?", "t", Object.entries(TIMES).map(([k, v]) => [k, v.q]));
  else {
    const G = GOALS[g!], T = TIMES[t!], line = FIRST_LINE[lang!][g!], L = lv === "b" ? LETTERS[lang!] : undefined;
    const paper = PAPERS[lang!];
    const out = g === "test" ? (paper && lang === "fr" ? { ...paper, url: paper.url.replace("322", DELF[lv!]) } : paper) : g === "study" && lv !== "b" ? READING[lang!] : undefined;
    const n = WORDS_A_DAY[min];
    body = (
      <div className="plan">
        <h1 ref={head} tabIndex={-1}>Your plan to {G.title}</h1>
        <p className="chips"><b translate="no">{LANGS[lang!]}</b><b>{LEVELS[lv!]}</b><b>{T.q}</b></p>

        <section className="cd gold"><h2>Say this today</h2><p className="line" lang={lang!} translate="no">{line[0]}</p>{HOW[line[0]] && <p className="how" translate="no">{HOW[line[0]]}</p>}{line[1] && <p>{line[1]}</p>}</section>

        <section><h2>Every day</h2>
          <div className="mins" role="group" aria-label="Minutes a day">{[5, 10, 20].map((m) => <button key={m} aria-pressed={min === m} onClick={() => setMin(m)}>{m} minutes</button>)}</div>
          <ol className="cd day">{MINUTES[min].map(([a, b], i) => <li key={a}><i>{i + 1}</i><div><b>{a}</b><span>{b}</span></div></li>)}</ol>
          {T.days > 0 && <p className="sum">{n} words a day for {T.days} days is {n * T.days} words. Miss a day? Carry on tomorrow.</p>}
        </section>

        <section><h2>Step by step</h2>
          <ol className="cd steps">{G.stages.map(([a, b], i) => <li key={a}><em>{T.parts[i]}</em><b>{a}</b><span>{b}</span></li>)}</ol>
          <p className="sum">Skip for now: {G.skip.charAt(0).toLowerCase() + G.skip.slice(1)}.</p>
        </section>

        <section><h2>Things to use</h2>
          <div className="use">
            {L && (L.url ? <a href={L.url} target="_blank" rel="noopener noreferrer"><b>{L.t}</b><span>{L.s}</span></a> : <div><b>{L.t}</b><span>{L.s}</span></div>)}
            {out && <a href={out.url} target="_blank" rel="noopener noreferrer"><b>{out.t}</b><span>{out.s}</span></a>}
            {g === "test" && !out && <div><b>Old papers</b><span>Look on your exam’s own website.</span></div>}
            {WORD_LIST[lang!] && <a href={`/words/${WORD_LIST[lang!]}`}><b>Most common words</b><span>Our free list. Start with the first 50.</span></a>}
            <Link to={`/discover?lang=${lang}&level=${lv}`}><b>Films at your level</b><span translate="no">{films.length ? films.map((f) => f[0]).join(", ") : "Films and series, and where to watch them."}</span></Link>
          </div>
        </section>

        <section className="end2">
          <h2>Keep your words</h2><p>Free. Save words from videos and practise them.</p>
          <Link className="go" to={user ? "/my-videos" : "/auth?mode=signup"} onClick={() => track("cta_clicked", { place: "goal_plan" })}>Try LinguaScript</Link>
        </section>
        <div className="foot"><button className="b2" onClick={send}>Send me this plan</button><button className="b2" onClick={() => { moved.current = true; setQ({}); }}>Start again</button></div>
        <p role="status" className="sum">{said}</p>
      </div>
    );
  }

  return (
    <div className="fh gl">
      <Seo title="What’s your goal?" description="Answer 4 quick questions and get a small, free language plan: what to do each day, and what to use." path="/goal" />
      <header><Link to="/">LinguaScript</Link></header>
      <main>{body}</main>
      {step < 5 && <img className="cham" src="/brand/chameleon-side.webp" alt="" width={520} height={336} />}
    </div>
  );
}
