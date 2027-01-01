// Friends (/friends): Buddy (you and one friend), Group (today's question) and This week.
// Everything comes from friends_home() in one go; the database decides what each friend may show.
// No typing between people: answers are picked from src/lib/friendQuestions.ts.
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { cleanLevel, levelColour, LEVEL_HEX, ownName } from "@/lib/chameleonLevel";
import { normalizeToken } from "@/lib/vocab";
import { fiveToday } from "@/lib/fiveToday";
import { askLang, question, questionOn, QUESTIONS } from "@/lib/friendQuestions";
import type { TopWord } from "@/lib/filmCoverage";
import { track } from "@/lib/analytics";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { PageLoading } from "@/components/PageLoading";
import { PetHello, helloPicture } from "@/components/pets/PetHello";
import "@/components/pets/pets.css";
import { Seo } from "@/components/Seo";
import { GiftScreen, waitingGift, type GiftPerson, type GiftsHome, type GiftView } from "@/components/friends/Gifts";
import { giftItem } from "@/lib/giftLines";
import "./discover.css";
import "./black.css";
import "./friends.css";

interface Person { id: string; self: boolean; name: string; pet: string; language: string; level: string | null; wear?: string[]; open: boolean; public: boolean; words: number | null; days: number[] | null; five: number | null }
interface Answer { user: string; day: string; question: number; answer: number; language: string }
interface Ask { id: string; from: string; to: string; question: number; answer: number | null; language: string | null }
interface Home { today: string; people: Person[]; answers: Answer[]; asks: Ask[]; nudged: string[]; nudgedBy: string[]; requests: { id: string; name: string; pet: string }[]; taipan: boolean }
type Tab = "buddy" | "group" | "week";
type Screen = "friends" | "add" | "requests" | "older" | null;

const TABS: [Tab, string][] = [["buddy", "Buddy"], ["group", "Group"], ["week", "This week"]];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const GOAL = 100;
const BUDDY = "ls.buddy";
// These functions are newer than the generated types.
const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;
const tone = (p?: { level: string | null } | null) => levelColour(p?.level);
const FAILED = "That didn’t work. Please try again.";

const Face = ({ p }: { p: { pet: string; level?: string | null; wear?: string[] } }) => (
  <span className="fr-face" style={{ borderColor: LEVEL_HEX[levelColour(p.level)] }}><img src={`${helloPicture(p.pet, levelColour(p.level), p.wear)}-still.webp`} alt="" width={240} height={240} /></span>
);
const Row = ({ label, count, onClick }: { label: string; count?: number; onClick: () => void }) => (
  <button onClick={onClick}><span>{label}</span>{count !== undefined && <em>{count}</em>}</button>
);
/** A line in the learner's language with the English under it. */
const Line = ({ text, english, lang }: { text: string; english: string; lang: string }) => (
  <><b translate="no" lang={lang}>{text}</b>{lang !== "en" && <span>{english}</span>}</>
);
const answerOf = (a: { question: number; answer: number; language: string | null }) => {
  const lang = askLang(a.language || "en");
  return <Line lang={lang} text={question(a.question, lang).answers[a.answer]} english={question(a.question, "en").answers[a.answer]} />;
};
/** Four whole answers to tap. */
const Pick = ({ q, lang, busy, onPick }: { q: number; lang: string; busy: boolean; onPick: (n: number) => void }) => {
  const l = askLang(lang);
  return <div className="fr-pick">{question(q, l).answers.map((t, i) => <button key={t} disabled={busy} onClick={() => onPick(i)}><Line lang={l} text={t} english={question(q, "en").answers[i]} /></button>)}</div>;
};

export default function Friends() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { learningLanguage } = useLanguage();
  const lang = (learningLanguage || "fr").toLowerCase();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(([t]) => t === params.get("tab"))?.[0] ?? "buddy") as Tab;

  const [home, setHome] = useState<Home | null>(null);
  const [failed, setFailed] = useState(false);
  const [five, setFive] = useState<TopWord[]>([]);
  const [colours, setColours] = useState<Record<string, string>>({});
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [screen, setScreen] = useState<Screen>(null);
  const [buddyId, setBuddyId] = useState(() => { try { return localStorage.getItem(BUDDY) || ""; } catch { return ""; } });
  const [askN, setAskN] = useState(() => Math.floor(Math.random() * QUESTIONS));
  const [hello, setHello] = useState<Record<string, number>>({});
  const [gifts, setGifts] = useState<GiftsHome | null>(null);
  const [gift, setGift] = useState<GiftView | null>(null);
  const [hideWelcome, setHideWelcome] = useState(false);
  const [busy, setBusy] = useState(false);
  const [box, setBox] = useState({ find: "", code: "", mine: "" });

  useEffect(() => { if (!authLoading && !user) navigate(`/auth?mode=signup&next=${encodeURIComponent(`/friends${window.location.search}`)}`); }, [authLoading, user, navigate]);

  const load = useCallback(async () => {
    if (!user) return;
    const words = await fiveToday(lang);
    const [h, saved, me, worn, given] = await Promise.all([
      rpc("friends_home", { _language: lang, _words: words.map((w) => w.w) }),
      words.length ? supabase.from("saved_words").select("word, state").eq("user_id", user.id).eq("language", lang).in("word", words.map((w) => w.w)) : Promise.resolve({ data: [] }),
      supabase.from("profiles").select("friend_code, username").eq("user_id", user.id).maybeSingle(),
      rpc("friends_wear"),
      rpc("gifts_home"),
    ]);
    setFive(words);
    setColours(Object.fromEntries(((saved.data ?? []) as { word: string; state: string | null }[]).map((w) => [normalizeToken(w.word), w.state ?? "red"])));
    const p = me.data as { friend_code: string | null; username: string | null } | null;
    setCode(p?.friend_code ?? "");
    setUsername(p?.username ?? "");
    setGifts(given.error ? null : given.data as GiftsHome);
    setFailed(!!h.error);
    if (h.error) return;
    const now = h.data as Home, clothes = (worn.data ?? []) as { user_id: string; pet_id: string; wear: string[] }[];
    setHome({ ...now, people: now.people.map((x) => ({ ...x, wear: clothes.find((c) => c.user_id === x.id && c.pet_id === x.pet)?.wear })) });
  }, [user, lang]);
  useEffect(() => { void load(); }, [load]);

  /** Do something in the database, say if it failed, then show the new state. */
  const act = async (fn: string, args: Record<string, unknown>, done?: string, say: Record<string, string> = {}) => {
    setBusy(true);
    const { error } = await rpc(fn, args);
    setBusy(false);
    if (error) { toast.error(Object.entries(say).find(([k]) => error.message.includes(k))?.[1] ?? FAILED); return false; }
    if (done) toast(done);
    await load();
    return true;
  };
  const wave = (id: string) => setHello((h) => ({ ...h, [id]: (h[id] ?? 0) + 1 }));

  // A friend's link: /friends?addFriend=CODE
  useEffect(() => {
    const c = params.get("addFriend");
    if (!c || !user) return;
    setParams((p) => { const n = new URLSearchParams(p); n.delete("addFriend"); return n; }, { replace: true });
    void act("add_friend_by_code", { _code: c }, "Sent. They’ll see your request in Friends.", { unknown_code: "That link doesn’t work any more.", cannot_friend_self: "That’s your own link." });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const people = useMemo(() => home?.people ?? [], [home]);
  const me = people.find((p) => p.self), friends = people.filter((p) => !p.self);
  const buddy = friends.find((p) => p.id === buddyId) ?? friends[0];
  const who = (id: string) => people.find((p) => p.id === id);
  const together = people.reduce((n, p) => n + (p.words ?? 0), 0);

  // 100 words in a week: the taipan. The database counts again before it gives him.
  useEffect(() => {
    if (!home || home.taipan || friends.length === 0 || together < GOAL) return;
    void rpc("claim_friends_pet").then(({ data }) => { if (data === true) { toast("100 words together. The taipan is yours now."); void load(); } });
  }, [home, friends.length, together, load]);

  if (authLoading || !user || (!home && !failed)) return <PageLoading />;

  const link = `${window.location.origin}/friends?addFriend=${code}`;
  const invite = async () => {
    if (!code) { setScreen("add"); return; }
    const text = `I’m learning ${ownName(lang)} with LinguaScript. Do you want to learn with me?`;
    track("friend_invite_shared", { language: lang });
    if (navigator.share) { try { await navigator.share({ title: "LinguaScript", text, url: link }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(`${text} ${link}`); toast("Link copied. Send it to a friend."); } catch { setScreen("add"); }
  };
  const doMine = async () => {
    setBusy(true);
    const missing = five.filter((w) => !colours[normalizeToken(w.w)]);
    const { error } = missing.length ? await supabase.from("saved_words").upsert(missing.map((w) => ({ user_id: user.id, word: w.w, language: lang, translation: w.m || "", ipa: "", pronunciation: "", context: "", state: "red" })) as any,
      { onConflict: "user_id,word,language", ignoreDuplicates: true }) : { error: null };
    setBusy(false);
    if (error) { toast.error("Those words didn’t save. Please try again."); return; }
    navigate("/flashcards?five=today");
  };
  const showProgress = async () => {
    const { error } = await supabase.from("profiles").update({ is_public: true } as any).eq("user_id", user.id);
    if (error) toast.error(FAILED); else { toast("Friends can see your progress now. Never your videos."); void load(); }
  };
  const remove = async (p: Person) => {
    if (!window.confirm(`Remove ${p.name} from your friends?`)) return;
    const { error } = await supabase.from("friendships").delete().or(`and(user_id.eq.${user.id},friend_id.eq.${p.id}),and(user_id.eq.${p.id},friend_id.eq.${user.id})`);
    if (error) toast.error(FAILED); else void load();
  };
  const decline = async (id: string) => { await supabase.from("friendships").delete().eq("user_id", id).eq("friend_id", user.id); void load(); };
  const choose = (id: string) => { setBuddyId(id); try { localStorage.setItem(BUDDY, id); } catch { /* private window */ } setScreen(null); setTab("buddy"); };
  const setTab = (t: Tab) => setParams((p) => { const n = new URLSearchParams(p); n.set("tab", t); return n; }, { replace: true });

  const shell = (children: ReactNode) => (
    <div className="fh dk bk fr">
      <Seo title="Friends" description="Learn with a friend." path="/friends" noindex />
      <main className="in">{children}</main>
      <FilmTabs />
    </div>
  );
  if (!home) return shell(<><div className="hd"><h1>Friends</h1><FilmTopLinks /></div><div className="cd" role="alert"><h2>Your friends didn’t load</h2><button className="big" style={{ marginTop: 14 }} onClick={() => { setFailed(false); void load(); }}>Try again</button></div></>);

  const top = (title: string, sub?: string) => <div className="fr-top"><button className="rd" aria-label="Back" onClick={() => setScreen(null)}>‹</button><div><h1>{title}</h1>{sub && <p className="sb">{sub}</p>}</div></div>;
  const form = (key: "find" | "code" | "mine", label: string, button: string, go: (v: string) => Promise<boolean>) => (
    <form className="cd" onSubmit={async (e: FormEvent) => { e.preventDefault(); const v = box[key].trim(); if (v && await go(v)) setBox((b) => ({ ...b, [key]: "" })); }}>
      <label><h2>{label}</h2><input className="own" value={box[key]} maxLength={24} autoCapitalize="none" autoCorrect="off" onChange={(e) => setBox((b) => ({ ...b, [key]: e.target.value }))} /></label>
      <button className="big wh" style={{ marginTop: 12 }} disabled={busy || !box[key].trim()}>{button}</button>
    </form>
  );
  const add = { unknown_user: "We couldn’t find that name.", unknown_code: "No one has that code.", cannot_friend_self: "That’s you.", taken: "Someone has that name already.", invalid: "Use 3 to 24 letters, numbers or _." };

  const person = (id: string): GiftPerson | undefined => { const x = who(id); return x && { id: x.id, name: x.self ? "You" : x.name, pet: x.pet, tone: tone(x), wear: x.wear }; };
  if (gift && gifts && me) return shell(<GiftScreen key={JSON.stringify(gift)} view={gift} gifts={gifts} me={person(me.id)!} who={person} lang={lang} rpc={rpc} reload={load} onLearn={doMine}
    onView={(v) => { if (!v && gift.see === "give" && gifts.welcome.includes(gift.to)) setHideWelcome(true); setGift(v); window.scrollTo(0, 0); }} />);
  if (screen === "friends") return shell(<>{top("My friends")}
    <div className="cd fr-list">{friends.map((p) => <div key={p.id}><button className="fr-in" onClick={() => choose(p.id)} aria-label={`Make ${p.name} your buddy`}><Face p={p} /><span><b>{p.name}</b><small>{p.id === buddy?.id ? "Your buddy" : ownName(p.language || "en")}</small></span></button><button className="pill" onClick={() => remove(p)}>Remove</button></div>)}
      {!friends.length && <p className="sb">Nobody here yet.</p>}</div>
    <button className="big" onClick={invite}>Invite a friend</button></>);
  if (screen === "requests") return shell(<>{top("Requests")}
    <div className="cd fr-list">{home.requests.map((r) => <div key={r.id}><span className="fr-in"><Face p={r} /><span><b>{r.name}</b></span></span><button className="pill" onClick={() => decline(r.id)}>No</button><button className="pill" aria-pressed="true" disabled={busy} onClick={() => act("accept_friend_request", { _other: r.id }, `You and ${r.name} are friends now.`)}>Yes</button></div>)}
      {!home.requests.length && <p className="sb">No requests right now.</p>}</div></>);
  if (screen === "add") return shell(<>{top("Add a friend")}
    <button className="big" style={{ marginBottom: 18 }} onClick={invite}>Send a link</button>
    {form("find", "Find by username", "Send a request", (v) => act("add_friend_by_username", { _username: v }, "Sent. They’ll see your request in Friends.", add))}
    {form("code", "Add with a code", "Add", (v) => act("add_friend_by_code", { _code: v }, "Sent. They’ll see your request in Friends.", add))}
    <div className="cd"><h2>Your code</h2><p className="fr-code" translate="no">{code || "–"}</p></div>
    {form("mine", username ? `Your username: ${username}` : "Choose your username", "Save", (v) => act("set_username", { _username: v }, "Saved.", add))}</>);

  const days = [...new Set(home.answers.map((a) => a.day))].filter((d) => d !== home.today);
  const said = (a: Answer) => { const p = who(a.user); return p && <div key={a.user} className={`fr-say${p.self ? " mine" : ""}`}><Face p={p} /><div><small>{p.self ? "You" : p.name}</small><p>{answerOf(a)}</p></div></div>; };
  if (screen === "older") return shell(<>{top("Older questions")}
    {days.map((d) => { const list = home.answers.filter((a) => a.day === d), q = list[0].question, l = askLang(lang); return <section key={d} className="fr-old"><p className="nt">{DAYS[(new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7]}</p><div className="bb"><Line lang={l} text={question(q, l).ask} english={question(q, "en").ask} /></div>{list.map(said)}</section>; })}
    {!days.length && <p className="nt">Come back tomorrow. Today’s question will be here.</p>}</>);

  const nudgers = home.nudgedBy.map(who).filter(Boolean) as Person[];
  const q = questionOn(home.today), ql = askLang(lang), today = home.answers.filter((a) => a.day === home.today), mine = today.find((a) => a.user === me?.id);
  const quiet = friends.filter((p) => !today.some((a) => a.user === p.id)), canNudge = quiet.filter((p) => !home.nudged.includes(p.id));

  const saved = waitingGift(), ready = gifts && saved && who(saved.to) && !gifts.sentToday.includes(saved.to) ? saved : null, newFriend = gifts?.welcome.map(who).find(Boolean);

  const noFriends = <section className="cd" style={{ textAlign: "center" }}>
    <div className="fr-two one"><PetHello petId={me?.pet ?? "chameleon"} tone={tone(me)} wear={me?.wear} hello={hello.me ?? 0} /></div>
    <h2>Learn with a friend</h2><p className="sb">You get the same 5 words, and you see the days you both came.</p>
    <button className="big" style={{ marginTop: 14 }} onClick={invite}>Invite a friend</button></section>;

  const buddyTab = () => {
    if (!buddy || !me) return noFriends;
    const both = (me.days ?? []).filter((d) => buddy.days?.includes(d)), same = buddy.language === lang;
    const toMe = home.asks.find((a) => a.to === me.id && a.from === buddy.id && a.answer === null);
    const fromMe = home.asks.find((a) => a.from === me.id && a.to === buddy.id);
    const lendable = ["trucker_hat", "sneakers"].find((i) => buddy.wear?.includes(i) && !me.wear?.includes(i) && !gifts?.asked.some((a) => a.to === buddy.id && a.item === i));
    const iDid = (me.five ?? 0) >= five.length && five.length > 0;
    const l = askLang(buddy.language || lang), n = askN % QUESTIONS;
    return <>
      <section className="cd">
        <div className="fr-two">
          <button onClick={() => wave("me")} aria-label="Say hello to your animal"><PetHello petId={me.pet} tone={tone(me)} wear={me.wear} hello={hello.me ?? 0} /><b>You</b></button>
          <button className="flip" onClick={() => wave(buddy.id)} aria-label={`Say hello to ${buddy.name}’s animal`}><PetHello petId={buddy.pet} tone={tone(buddy)} wear={buddy.wear} hello={hello[buddy.id] ?? 0} /><b>{buddy.name}</b></button>
        </div>
        <h2 style={{ textAlign: "center" }}>You and {buddy.name}</h2>
        {buddy.open ? <><p className="sb" style={{ textAlign: "center" }}>{both.length} of 7 days together this week</p>
          <div className="fr-days">{DAYS.map((d, i) => <span key={d}><i className={both.includes(i + 1) ? "y" : ""} /><em aria-label={`${d}${both.includes(i + 1) ? ", together" : ""}`}>{d[0]}</em></span>)}</div></>
          : <p className="sb" style={{ textAlign: "center" }}>{buddy.name} keeps their progress private.</p>}
        {gifts && <div className="gi-row">
          {!gifts.sentToday.includes(buddy.id) && <button className="pill" onClick={() => setGift({ see: "give", to: buddy.id, back: false })}>Give a gift</button>}
          {lendable && <button className="pill" onClick={() => setGift({ see: "borrow", to: buddy.id, item: lendable })}>Borrow the {giftItem(lendable).name.toLowerCase()}</button>}</div>}
      </section>
      {toMe && <section className="cd hot"><p className="sb">{buddy.name} asks you</p><div className="bb" style={{ marginTop: 8 }}><Line lang={ql} text={question(toMe.question, ql).ask} english={question(toMe.question, "en").ask} /></div>
        <Pick q={toMe.question} lang={lang} busy={busy} onPick={(i) => act("friend_ask_answer", { _id: toMe.id, _answer: i, _language: ql }, `Sent to ${buddy.name}.`)} /></section>}
      {same && five.length > 0 && <section className="cd"><h2>Same 5 words today</h2>
        <div className="wr" style={{ margin: "14px 0" }} translate="no">{five.map((w) => <span key={w.w} className={`tl ${colours[normalizeToken(w.w)] ?? ""}`}>{w.w}</span>)}</div>
        {buddy.open && <p className="sb" style={{ marginBottom: 14 }}>{(buddy.five ?? 0) >= five.length ? `${buddy.name} has done theirs.` : buddy.five ? `${buddy.name} has done ${buddy.five} of ${five.length}.` : `${buddy.name} hasn’t started yet.`}</p>}
        {iDid ? <p style={{ fontWeight: 900 }}>You’ve done yours today.</p> : <button className="big" disabled={busy} onClick={doMine}>Do mine</button>}</section>}
      <section className="cd"><h2>Ask {buddy.name} something</h2>
        {fromMe && fromMe.answer === null ? <><p className="sb">You asked. {buddy.name} hasn’t answered yet.</p><div className="fr-card"><Line lang={l} text={question(fromMe.question, l).ask} english={question(fromMe.question, "en").ask} /></div></>
          : <>{fromMe && <><p className="sb">{question(fromMe.question, "en").ask} {buddy.name} said:</p><div className="fr-card got">{answerOf({ question: fromMe.question, answer: fromMe.answer!, language: fromMe.language })}</div></>}
            <div className="fr-card"><Line lang={l} text={question(n, l).ask} english={question(n, "en").ask} /></div>
            <div className="fr-btns"><button className="pill" onClick={() => setAskN((x) => x + 1)}>Another one</button><button className="big wh" disabled={busy} onClick={() => act("friend_ask", { _to: buddy.id, _question: n }, `Sent to ${buddy.name}.`, { too_many: "That’s enough for today. Try again tomorrow." })}>Send it</button></div></>}
      </section>
      <div className="cd ls"><Row label="My friends" count={friends.length} onClick={() => setScreen("friends")} /><Row label="Add a friend" onClick={() => setScreen("add")} /></div>
    </>;
  };

  const groupTab = () => <>
    <p className="nt">Today’s question</p>
    <div className="bb" style={{ marginTop: 8 }}><Line lang={ql} text={question(q, ql).ask} english={question(q, "en").ask} /></div>
    <button className="fr-mid" onClick={() => wave("group")} aria-label="Say hello to the chameleon"><PetHello petId="chameleon" tone={tone(me)} hello={hello.group ?? 0} /></button>
    {!mine ? <><p className="nt" style={{ marginTop: 0 }}>{today.length ? "Answer first, then you see what they said." : "Pick your answer"}</p>
      <Pick q={q} lang={lang} busy={busy} onPick={async (i) => { if (await act("friend_answer", { _question: q, _answer: i, _language: ql })) wave("group"); }} /></>
      : <>{today.map(said)}
        {quiet.map((p) => <div key={p.id} className="fr-say"><Face p={p} /><div><small>{p.name}</small><p><b>…</b><span>Hasn’t answered yet</span></p></div></div>)}
        {canNudge[0] && <button className="big" style={{ margin: "18px 0 14px" }} disabled={busy} onClick={() => act("friend_nudge", { _to: canNudge[0].id }, `${canNudge[0].name} will see it in Friends.`)}>Nudge {canNudge[0].name}</button>}</>}
    <div className="cd ls" style={{ marginTop: 18 }}><Row label="Older questions" count={days.length} onClick={() => setScreen("older")} /><Row label="Add someone to the group" onClick={() => setScreen("add")} /></div>
  </>;

  const weekTab = () => <>
    <section className="cd"><h2>This week</h2><p className="sb">Words you all got right</p>
      <ol className="fr-week">{[...people].sort((a, b) => (b.words ?? -1) - (a.words ?? -1)).map((p, i) => <li key={p.id} className={p.self ? "me" : ""}><b>{p.open ? i + 1 : ""}</b><Face p={p} /><span><b>{p.self ? "You" : p.name}</b><small><span translate="no">{ownName(p.language || "en")}</span>, {cleanLevel(p.level).toUpperCase()}</small></span><em>{p.open ? <><b>{p.words ?? 0}</b><small>words</small></> : <small>Private</small>}</em></li>)}</ol></section>
    <section className="cd fr-goal"><div><h2>Together: {Math.min(together, GOAL)} of {GOAL}</h2><p className="sb">{home.taipan ? "The taipan is yours. You’ll find him in My animals." : friends.length ? "Reach 100 this week and you get the taipan" : "With a friend, 100 words in a week gets you the taipan"}</p></div>
      <img className={home.taipan ? "" : "no"} src="/pets/hello/taipan-still.webp" alt="" width={240} height={240} /><div className="bar"><i style={{ width: `${Math.min(100, together)}%` }} /></div></section>
    <button className="big" style={{ marginBottom: 18 }} onClick={invite}>Invite a friend</button>
    <div className="cd ls"><Row label="Find by username" onClick={() => setScreen("add")} /><Row label="Requests" count={home.requests.length} onClick={() => setScreen("requests")} /></div>
  </>;

  return shell(<>
    <div className="hd"><h1>Friends</h1><FilmTopLinks /><button className="pill" translate="no" onClick={() => navigate("/profile")}>{ownName(lang)}</button></div>
    <div className="fr-tabs" role="tablist">{TABS.map(([t, name]) => <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{name}</button>)}</div>
    {gifts?.inbox.filter((g) => who(g.from)).slice(0, 2).map((g) => <button key={g.id} className="cd fr-note" onClick={() => setGift({ see: "open", id: g.id })}><b>{who(g.from)!.name} {g.kind === "gift" ? "sent you a gift" : "asks you a favour"}</b><span>{g.kind === "gift" ? "Open" : "See"}</span></button>)}
    {ready ? <button className="cd fr-note" onClick={() => setGift({ see: "give", to: ready.to, back: ready.back })}><b>{gifts!.words >= 5 ? `Your gift for ${who(ready.to)!.name} is wrapped` : `Your gift for ${who(ready.to)!.name} needs ${5 - gifts!.words} more ${gifts!.words === 4 ? "word" : "words"}`}</b><span>{gifts!.words >= 5 ? "Send" : "See"}</span></button>
      : newFriend && !hideWelcome && <button className="cd fr-note" onClick={() => setGift({ see: "give", to: newFriend.id, back: false })}><b>{newFriend.name} is here. Give a welcome gift?</b><span>Choose</span></button>}
    {home.requests.length > 0 && <button className="cd fr-note" onClick={() => setScreen("requests")}><b>{home.requests.length === 1 ? `${home.requests[0].name} wants to learn with you` : `${home.requests.length} people want to learn with you`}</b><span>See</span></button>}
    {nudgers.length > 0 && !mine && <button className="cd fr-note" onClick={() => setTab("group")}><b>{nudgers[0].name} is waiting for your answer</b><span>Answer</span></button>}
    {friends.length > 0 && me && !me.public && <button className="cd fr-note" onClick={showProgress}><b>Friends can’t see your progress yet</b><span>Show it</span></button>}
    {tab === "buddy" ? buddyTab() : tab === "group" ? groupTab() : weekTab()}
  </>);
}
