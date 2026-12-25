// The whole path behind the Instagram present, one job on each screen:
//   present → demo (save 3 words, make a line) → free account → buddies → laptop link
// /gift starts at the present, /demo at the language. The words go into the
// normal guest words, so useAuth moves them into the account at sign-in, and
// PetProvider does the same with the chameleon.
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { track } from "@/lib/analytics";
import { migrateGuestWords, saveGuestWord } from "@/lib/guestWords";
import { hasSpeechSynthesis, speakViaCloud } from "@/lib/cloudSpeech";
import { DEMO_LINES, LINE_EN, type DemoLine } from "./demoLines";
import { MAX_BUDDIES, buddyLink, connectPendingBuddy, countInvite, invitesSent, loadBuddies, rememberBuddy } from "./buddies";
import { useCookieGap } from "./useCookieGap";
import "./gift.css";

// three.js is only needed for the present, never for /demo.
const Present = lazy(() => import("@/components/landing/FreeChameleonGift"));

const DEMO = ["pick", "tap", "meaning", "catch", "find", "hear", "line", "alive", "words"] as const;
type Step = "present" | (typeof DEMO)[number] | "account" | "buddy" | "get";
type Colour = "red" | "orange" | "green";
const STORE = "https://chromewebstore.google.com/detail/linguascript-learn-langua/pdooaedahecfoajjgjkmfeejffipfjfe";
const storeLink = (medium: string) => `${STORE}?utm_source=linguascript_site&utm_medium=${medium}&utm_campaign=gift`;
const inInstagram = /Instagram|FBAN|FBAV/i.test(navigator.userAgent);
const onPhone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const ART = "/gift-demo/";

function say(text: string, lang: string) {
  if (hasSpeechSynthesis()) {
    const voices = window.speechSynthesis.getVoices();
    // An empty list only means the voices are still loading.
    if (!voices.length || voices.some((v) => v.lang.toLowerCase().startsWith(lang))) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = 0.9;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      return;
    }
  }
  void speakViaCloud(text, lang);
}

const Speaker = ({ dark = false }: { dark?: boolean }) => (
  <svg width={dark ? 30 : 48} height={dark ? 30 : 48} viewBox="-44 -44 88 88" aria-hidden stroke={dark ? "#12261A" : "#fff"} strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M-34 -14h16l22 -20v68l-22 -20h-16Z" fill={dark ? "#12261A" : "#fff"} /><path d="M20 -16q12 16 0 32M34 -28q22 28 0 56" />
  </svg>
);
const Pet = ({ mood = "", ...rest }: { mood?: "" | "-red" | "-orange"; className?: string; style?: CSSProperties }) =>
  <img src={`${ART}cham${mood}.webp`} alt="" {...rest} />;

interface Saved { step: Step; lang: string | null }
const RESUME = "ls.giftJourney";
const readSaved = (): Saved | null => {
  try { return JSON.parse(sessionStorage.getItem(RESUME) || "null"); } catch { return null; }
};

export default function GiftJourney({ start }: { start: "present" | "pick" }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, loading } = useAuth();
  const cookieGap = useCookieGap();
  const present = start === "present";

  const [{ step, lang }, setAt] = useState<Saved>(() => {
    // Back from the sign-in page, or a refresh: carry on, don't start again.
    if (params.get("go") === "buddy") return { step: "buddy", lang: readSaved()?.lang ?? null };
    if (params.get("claim") || params.get("buddy")) return { step: start, lang: null };
    const saved = readSaved();
    if (!saved || (saved.step !== "present" && saved.step !== "pick" && DEMO.includes(saved.step as never) && !saved.lang)) return { step: start, lang: null };
    return saved.step === "present" && !present ? { step: "pick", lang: null } : saved;
  });
  const demo: DemoLine | null = DEMO_LINES.find((d) => d.code === lang) ?? null;
  const [note, setNote] = useState("");

  const go = useCallback((next: Step, language?: string) => {
    setNote("");
    setAt((at) => {
      const to = { step: next, lang: language ?? at.lang };
      try { sessionStorage.setItem(RESUME, JSON.stringify(to)); } catch { /* ignore */ }
      return to;
    });
    window.scrollTo(0, 0);
  }, []);
  const done = (next: Step) => {
    track("demo_step_completed", { step, language: lang });
    go(next);
  };

  useEffect(() => { rememberBuddy(params.get("buddy")); }, [params]);
  useEffect(() => { if (user) void connectPendingBuddy(); }, [user]);
  // Signed in already: move the three words over together, once they are all caught.
  useEffect(() => { if (step === "find" && user) void migrateGuestWords(user.id); }, [step, user]);
  // Already signed in: there is no account to make.
  useEffect(() => {
    if (step === "account" && user) go("buddy");
    if (step === "buddy" && !loading && !user) go("account");
  }, [step, user, loading, go]);

  const keepWord = (i: number) => {
    if (!demo) return;
    const w = demo.words[i];
    saveGuestWord({
      word: w.word, translation: w.en, pronunciation: w.reading ?? "", ipa: "", language: demo.code,
      context: demo.subtitle.map((p) => (typeof p === "number" ? (p === 1 ? demo.words[p].tile : demo.words[p].word) : p)).join(""),
    });
    track("word_saved", { language: demo.code, source: "demo" });
  };

  const at = DEMO.indexOf(step as never);
  const back: Step | null = at > 0 ? DEMO[at - 1] : at === 0 && present ? "present" : null;
  const Bar = ({ night = false }: { night?: boolean }) => (
    <div className={`bar${night ? " night" : ""}`}>
      {back && (
        <button aria-label="Back" onClick={() => go(back)}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d="M14 4L7 11L14 18" stroke="#12261A" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
      {DEMO.slice(1).map((s, i) => <i key={s} className={i < at ? "on" : ""} />)}
    </div>
  );
  const page = (bg: string, children: ReactNode) => (
    <main className="gj" style={{ background: bg, "--cookies": `${cookieGap}px` } as CSSProperties}><div className="in">{children}</div></main>
  );

  if (step === "present") {
    return (
      <Suspense fallback={<main className="gj" style={{ background: "#1B6B4A" }} />}>
        <main className="gj" style={{ background: "#1B6B4A", color: "#fff", "--cookies": `${cookieGap}px` } as CSSProperties}>
          <Present returnTo="/gift" festive fromFriend={!!params.get("buddy")} onNext={() => go("pick")} />
        </main>
      </Suspense>
    );
  }
  if (step === "account") return page("#D9F5E1", <Account demo={demo} present={present} onSkip={() => go("get")} />);
  if (step === "buddy") return page("#FFE3D3", user ? <Buddies userId={user.id} onNext={() => go("get")} /> : <p className="push">One second…</p>);
  if (step === "get") return page("#FFD54A", <GetIt email={user?.email ?? ""} onStart={() => navigate(user ? "/discover" : "/onboarding")} />);

  if (step === "pick" || !demo) {
    return page("#D9F5E1", <>
      <h1 style={{ marginTop: "clamp(8px,4dvh,40px)" }}>Pick a language</h1>
      <div className="langs">
        {DEMO_LINES.map((d) => (
          <button key={d.code} translate="no" lang={d.code} onClick={() => { track("demo_step_completed", { step: "pick", language: d.code }); go("tap", d.code); }}>{d.name}<span>{d.hello}</span></button>
        ))}
      </div>
      <p className="small">More languages when you join</p>
      <Pet className="feet push" style={{ width: "min(46%,24dvh)" }} />
    </>);
  }

  const shared = { demo, note, setNote, keepWord, Bar, page, done };
  // key: each screen starts fresh.
  return <DemoStep key={`${step}-${demo.code}`} step={step} {...shared} />;
}

const Tile = ({ children, c, lg, lang }: { children: ReactNode; c: Colour; lg?: boolean; lang: string }) =>
  <span className={`tile ${c}${lg ? " lg" : ""}`} translate="no" lang={lang}>{children}</span>;
const Film = ({ art, high, pet, children }: { art: string; high?: boolean; pet?: ReactNode; children?: ReactNode }) =>
  <div className={`film${high ? " high" : ""}`}><img className="bg" src={`${ART}${art}.svg`} alt="" />{pet}{children}</div>;
const Sub = ({ demo, part }: { demo: DemoLine; part: (i: number) => ReactNode }) => (
  <div className="sub"><span translate="no" lang={demo.code}>{demo.subtitle.map((p, k) => typeof p === "number" ? <i key={k}>{part(p)}</i> : p)}</span></div>
);

interface DemoProps {
  step: Step; demo: DemoLine; note: string; setNote: (s: string) => void; keepWord: (i: number) => void;
  Bar: (p: { night?: boolean }) => JSX.Element; page: (bg: string, c: ReactNode) => JSX.Element; done: (s: Step) => void;
}

function DemoStep({ step, demo, note, setNote, keepWord, Bar, page, done }: DemoProps) {
  const [right, setRight] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [read, setRead] = useState(false);
  const moon = demo.words[0];
  // "Look" opens the line, so it has its capital letter.
  const cap = (i: number) => (i === 1 ? demo.words[i].tile : demo.words[i].word);

  if (step === "tap") return page("#12482F", <>
    {Bar({ night: true })}
    <Film art="night" pet={<Pet className="pet" />}>
      <Sub demo={demo} part={(i) => i === 0 ? <button onClick={() => { say(moon.word, demo.code); done("meaning"); }}>{moon.word}</button> : cap(i)} />
    </Film>
    <h1 className="push" style={{ color: "#fff" }}>Tap the<br />glowing word</h1>
    <div className="push" />
  </>);

  if (step === "meaning") return page("#D9F5E1", <>
    {Bar({ night: true })}
    <Film art="night" pet={<Pet className="pet" />}><Sub demo={demo} part={(i) => i === 0 ? <b className="orange-t">{moon.word}</b> : cap(i)} /></Film>
    <div className="word push"><strong translate="no" lang={demo.code}>{moon.word}</strong><button className="hear sm" aria-label="Hear it" onClick={() => say(moon.word, demo.code)}><Speaker dark /></button></div>
    {moon.reading && <p translate="no">{moon.reading}</p>}
    <p>means</p>
    <p className="means">{moon.en}</p>
    <button className="big push" onClick={() => { keepWord(0); done("catch"); }}>Save word</button>
  </>);

  if (step === "catch") {
    const all = picked.length === 2;
    return page("#D9F5E1", <>
      {Bar({ night: true })}
      <Film art="night" pet={<Pet className="pet" mood="-red" />}>
        <Sub demo={demo} part={(i) => i === 0 || picked.includes(i) ? <b className="red-t">{cap(i)}</b>
          : <button onClick={() => { say(demo.words[i].word, demo.code); keepWord(i); setPicked((p) => [...p, i]); }}>{cap(i)}</button>} />
      </Film>
      <h1 style={{ fontSize: "2rem" }}>{all ? "You caught 3!" : "You caught one!"}</h1>
      <div className="saved">
        {[0, ...picked].map((i) => <div key={i} className="card"><Tile lang={demo.code} c="red">{demo.words[i].tile}</Tile><span>{demo.words[i].en}</span></div>)}
        {Array.from({ length: 2 - picked.length }, (_, k) => <div key={k} className="empty" />)}
      </div>
      {all ? <button className="big push" onClick={() => done("find")}>Next</button> : <p className="push" style={{ fontWeight: 800 }}>Now tap the 2 glowing words</p>}
    </>);
  }

  if (step === "find") return page("#D9F5E1", <>
    {Bar({})}
    <h1 style={{ fontSize: "1.9rem" }}>Which one is</h1>
    <div className="row"><Tile lang={demo.code} c={right ? "orange" : "red"} lg>{moon.tile}</Tile></div>
    <div className="pics">
      {["house", "moon", "fish", "apple"].map((p) => (
        <button key={p} aria-label={p} disabled={right} className={right && p === "moon" ? "yes" : ""}
          onClick={() => p === "moon" ? (setRight(true), setNote("")) : setNote("Not that one. Try again")}><img src={`${ART}${p}.svg`} alt="" /></button>
      ))}
    </div>
    <p className="say" aria-live="polite">{right ? "Yes! Orange means learning" : note || "Tap the picture"}</p>
    {right && <button className="big push" onClick={() => { say(moon.tile, demo.code); done("hear"); }}>Next</button>}
  </>);

  if (step === "hear") return page("#D9F5E1", <>
    {Bar({})}
    <h1 style={{ fontSize: "2.1rem" }}>Tap what you hear</h1>
    <button className="hear" aria-label="Hear it again" onClick={() => say(moon.tile, demo.code)}><Speaker /></button>
    {read ? <p style={{ fontWeight: 800 }}>Tap the word for “{moon.en}”</p> : <button className="plain" onClick={() => setRead(true)}>No sound? Read it</button>}
    <div className="row">
      {[1, 0, 2].map((i) => (
        <button key={i} disabled={right} translate="no" lang={demo.code} className={`tile lg ${i ? "red" : right ? "green" : "orange"}`}
          onClick={() => i === 0 ? (setRight(true), setNote("")) : setNote("Not that one. Try again")}>{demo.words[i].tile}</button>
      ))}
    </div>
    <p className="say" aria-live="polite" style={right ? { color: "#15803D", fontSize: "1.6rem", fontWeight: 900 } : undefined}>{right ? "It turned green!" : note}</p>
    {right && <><Pet className="feet" style={{ width: "min(46%,20dvh)" }} /><button className="big push" onClick={() => done("line")}>Next</button></>}
  </>);

  if (step === "line") return page("#D9F5E1", <>
    {Bar({ night: true })}
    <Film art="where" high pet={<Pet className="pet" />} />
    <h1 style={{ fontSize: "2rem" }}>Where is the moon?</h1>
    <p>Say this to bring it out:<br /><b style={{ fontWeight: 900 }}>{LINE_EN}</b></p>
    <div className="row" aria-live="polite">
      {demo.line.map((l, k) => k < picked.length ? <Tile lang={demo.code} key={k} c={l.word === 0 ? "green" : "orange"}>{l.text}</Tile> : <span key={k} className={`slot${k === picked.length ? " next" : ""}`} />)}
    </div>
    <p className="say" aria-live="polite">{note || "Tap the words in order"}</p>
    <div className="row push" style={{ minHeight: 60 }}>
      {[2, 0, 1].filter((w) => !picked.includes(w)).map((w) => (
        <button key={w} translate="no" lang={demo.code} className={`tile ${w === 0 ? "green" : "red"}`} onClick={() => {
          if (demo.line[picked.length].word !== w) { setNote("Not yet. Try another one"); return; }
          setNote("");
          if (picked.length === 2) { say(demo.say, demo.code); done("alive"); } else setPicked((p) => [...p, w]);
        }}>{demo.words[w].tile}</button>
      ))}
    </div>
  </>);

  if (step === "alive") return page("#D9F5E1", <>
    {Bar({ night: true })}
    <Film art="alive" high pet={<Pet className="pet" />} />
    <h1>You did it!</h1>
    <div className="row">{demo.line.map((l) => <Tile lang={demo.code} key={l.word} c={l.word === 0 ? "green" : "orange"}>{l.text}</Tile>)}</div>
    <p>{LINE_EN}</p>
    <button className="plain" onClick={() => say(demo.say, demo.code)}>Hear it again</button>
    <button className="big push" onClick={() => { track("demo_completed", { language: demo.code }); done("words"); }}>Next</button>
  </>);

  return page("#D9F5E1", <>
    {Bar({})}
    <h1>You caught<br />3 words</h1>
    <div className="saved">
      {demo.words.map((w, i) => <div key={w.word} className="card"><Tile lang={demo.code} c={i ? "orange" : "green"}>{w.tile}</Tile><span>{w.en}</span></div>)}
    </div>
    <p>This was a quick try. For real,<br />a word needs more practice.</p>
    <Pet className="feet push" style={{ width: "min(50%,20dvh)" }} />
    <button className="big push" onClick={() => done("account")}>Keep my words</button>
  </>);
}

function Account({ demo, present, onSkip }: { demo: DemoLine | null; present: boolean; onSkip: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mail, setMail] = useState(false);
  const next = `/auth?next=${encodeURIComponent(present ? "/gift?go=buddy" : "/demo?go=buddy")}`;

  const join = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    track("signup_started", { method: "email", mode: "gift" });
    try {
      const { data, error: failed } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/discover` } });
      if (failed) {
        setError(/already/i.test(failed.message) ? "You already have an account. Tap “I have an account”."
          : /fetch|network|load failed/i.test(failed.message) ? "No internet. Please try again." : failed.message);
      } else if (!data.session) {
        // Supabase hides "already registered" behind a user with no identities.
        if ((data.user?.identities?.length ?? 0) === 0) setError("You already have an account. Tap “I have an account”.");
        else setMail(true);
      }
      // With a session, useAuth sees the user and the journey moves on by itself.
    } catch { setError("That didn’t work. Please try again."); }
    setBusy(false);
  };

  if (mail) return <>
    <h1 className="push">Check your email</h1>
    <p>We sent a link to<br /><b translate="no">{email}</b></p>
    <p>Tap it to keep {present ? "him and " : ""}your words.</p>
    <Pet className="feet" style={{ width: "56%" }} />
    <button className="big push" onClick={onSkip}>Next</button>
  </>;
  return <>
    <h1 style={{ marginTop: "clamp(4px,3dvh,32px)" }}>{present ? <>Keep him and<br />your {demo ? "3 " : ""}words</> : <>Keep your<br />3 words</>}</h1>
    {demo && <div className="row">{demo.words.map((w, i) => <span key={w.word} translate="no" className={`tile ${i ? "orange" : "green"}`} style={{ fontSize: "1.05rem" }}>{w.tile}</span>)}</div>}
    <Pet className="feet" style={{ width: "min(52%,20dvh)" }} />
    <form onSubmit={join}>
      <input id="gift-email" type="email" inputMode="email" autoComplete="email" placeholder="Email" aria-label="Email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <input id="gift-password" type="password" autoComplete="new-password" placeholder="Make a password" aria-label="Make a password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p className="bad" role="alert">{error}</p>}
      <button className="big" disabled={busy}>{busy ? "One second…" : "Keep them"}</button>
    </form>
    <p>Free. No card.</p>
    {/* Google blocks its sign-in inside Instagram, so don't send people into a wall. */}
    <Link className="plain" to={next}>{inInstagram ? "I have an account" : "I have an account, or use Google"}</Link>
    <p className="small push"><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link></p>
  </>;
}

function Buddies({ userId, onNext }: { userId: string; onNext: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [joined, setJoined] = useState(0);
  const [sent, setSent] = useState(invitesSent);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let alive = true;
    let tries = 0;
    // The profile of a brand-new account can take a moment to appear.
    const load = async () => {
      const b = await loadBuddies(userId).catch(() => null);
      if (!alive) return;
      if (b) { setCode(b.code); setJoined(b.joined); }
      if (!b?.code && tries++ < 5) setTimeout(load, 1200);
      else if (!b?.code) setMsg("Your link isn’t ready. You can invite friends later in Friends.");
    };
    void load();
    return () => { alive = false; };
  }, [userId]);

  const counted = (how: string) => { setSent(countInvite()); track("buddy_invited", { how }); };
  const copy = async () => {
    if (!code) return;
    try { await navigator.clipboard.writeText(buddyLink(code)); counted("copy"); setMsg("Link copied. Send it to a friend."); }
    catch { setMsg(buddyLink(code)); }
  };
  const invite = async () => {
    if (!code) return;
    if (!navigator.share) return copy();
    try {
      await navigator.share({ text: "I got you a present. Learn a language with me?", url: buddyLink(code) });
      counted("share");
      setMsg("Sent! When they join, say yes in Friends.");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") void copy();
    }
  };
  const used = Math.max(joined, sent);
  const full = used >= MAX_BUDDIES;
  return <>
    <h1 style={{ marginTop: "clamp(4px,3dvh,32px)" }}>Learn with<br />a buddy</h1>
    <p>Pick 1 friend. You can add up to {MAX_BUDDIES}.</p>
    <div className="row push" style={{ alignItems: "flex-end", flexWrap: "nowrap" }}><img src={`${ART}hedgehog.webp`} alt="" style={{ width: "30%" }} /><Pet style={{ width: "46%" }} /></div>
    <div className="buddies">
      {Array.from({ length: MAX_BUDDIES }, (_, k) => k < joined ? <span key={k} className="in5" aria-label="Joined"><img src={`${ART}hedgehog.webp`} alt="" /></span>
        : k < sent ? <span key={k} className="sent" aria-label="Invited">✓</span>
        : k === used ? <button key={k} aria-label="Invite a friend" onClick={invite}>+</button> : <span key={k} aria-hidden>+</span>)}
    </div>
    <p className="say" aria-live="polite" style={{ overflowWrap: "anywhere" }}>{msg || "They get a present too"}</p>
    <div className="push" style={{ display: "grid", gap: 14 }}>
      {used > 0 && <button className="big" onClick={onNext}>Next</button>}
      {!full && <button className={`big${used ? " white" : ""}`} disabled={!code} onClick={invite}>{used ? "Invite one more" : code ? "Invite a friend" : "One second…"}</button>}
      <div className="row" style={{ gap: 0 }}>
        {!full && <button className="plain" onClick={copy}>Copy the link</button>}
        {used === 0 && <button className="plain" onClick={onNext}>Not now</button>}
      </div>
    </div>
  </>;
}

function GetIt({ email, onStart }: { email: string; onStart: () => void }) {
  const [msg, setMsg] = useState("");
  const link = storeLink(onPhone ? "phone_to_laptop" : "website");
  const mail = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Open this on my laptop: LinguaScript")}&body=${encodeURIComponent(`Add LinguaScript to Chrome:\n${link}\n\nThen open Netflix or YouTube and tap a word.`)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setMsg("Copied. Now send it to yourself."); track("laptop_link_sent", { how: "copy" }); }
    catch { setMsg(link); }
  };
  return <>
    <h1 style={{ marginTop: "clamp(4px,3dvh,32px)" }}>Now watch<br />a real film</h1>
    <div className="box push">
      <h2>On your laptop</h2>
      <p>Works on Netflix and YouTube</p>
      {onPhone ? <>
        <a className="big" href={mail} onClick={() => { track("laptop_link_sent", { how: "email" }); setMsg("Press send. Then open it on your laptop."); }}>Email me the link</a>
        <button className="plain" onClick={copy}>Copy the link</button>
      </> : <a className="big" href={link} target="_blank" rel="noopener noreferrer">Add to Chrome</a>}
      {msg && <p aria-live="polite" style={{ fontWeight: 800, overflowWrap: "anywhere" }}>{msg}</p>}
    </div>
    <div className="box">
      <h2>On your phone</h2>
      <p>Android app: coming soon</p>
      <button className="plain" onClick={onStart}>Start here for now</button>
    </div>
    <img className="feet push" src="/pets/chameleon-side.png" alt="" style={{ width: "min(56%,24dvh)" }} />
  </>;
}
