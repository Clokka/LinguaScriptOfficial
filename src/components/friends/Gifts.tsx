// Gifts between friends: open one, send one back, welcome a new friend, borrow a cap for a day.
// You learn 5 words to wrap a gift; a welcome gift needs none. Always a "Not today": nobody owes anybody a gift.
// The rules live in the database (docs/sql/gifts.sql). Without them `gifts` is null and nothing shows.
import { lazy, Suspense, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PetHello } from "@/components/pets/PetHello";
import { GIFT_ITEMS, giftItem, giftLang, giftLine, linesFor } from "@/lib/giftLines";
import { petals } from "@/lib/petals";
import type { LevelColour } from "@/lib/chameleonLevel";
import type { GiftSceneHandle } from "@/components/pets/GiftScene";
import "./gifts.css";

const GiftScene = lazy(() => import("@/components/pets/GiftScene"));

export interface GiftsHome { words: number; mine: string[]; inbox: { id: string; from: string; kind: "gift" | "borrow"; item: string | null; language: string }[]; sentToday: string[]; asked: { to: string; item: string }[]; welcome: string[] }
export interface GiftPerson { id: string; name: string; pet: string; tone: LevelColour; wear?: string[] }
export type GiftView = { see: "open"; id: string } | { see: "give"; to: string; back: boolean } | { see: "borrow"; to: string; item: string };
type Rpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;

const WAITING = "ls.gift"; // picked, but the words aren't done yet
export const waitingGift = (): { to: string; item: string; back: boolean } | null => { try { return JSON.parse(localStorage.getItem(WAITING) || "null"); } catch { return null; } };
const keep = (g: { to: string; item: string; back: boolean } | null) => { try { if (g) localStorage.setItem(WAITING, JSON.stringify(g)); else localStorage.removeItem(WAITING); } catch { /* private window */ } };
const NEED = 5;
const FAILED = "That didn’t work. Please try again.";

const Pic = ({ item, tone }: { item: string; tone: LevelColour }) => (
  <img className="gi-pic" alt="" src={item === "trucker_hat" ? `/pets/hello/chameleon-${tone}-cap-still.webp` : item === "sneakers" ? `/pets/hello/chameleon-${tone}-shoes-still.webp` : `/gifts/p/${item}.webp`} />
);
const Say = ({ n, lang }: { n: number; lang: string }) => (
  <div className="fr-card gi-say"><b translate="no" lang={giftLang(lang)}>{giftLine(n, lang)}</b>{giftLang(lang) !== "en" && <span>{giftLine(n, "en")}</span>}</div>
);

interface Props { view: GiftView; gifts: GiftsHome; me: GiftPerson; who: (id: string) => GiftPerson | undefined; lang: string; rpc: Rpc; onLearn: () => void; onView: (v: GiftView | null) => void; reload: () => Promise<void> }

export function GiftScreen({ view, gifts, me, who, lang, rpc, onLearn, onView, reload }: Props) {
  const [busy, setBusy] = useState(false);
  type Got = { item: string; line: number; language: string; from: string };
  const [got, setGot] = useState<Got | null>(null);
  const given = useRef<Got | null>(null);
  const scene = useRef<GiftSceneHandle>(null);
  const [show, setShow] = useState<"loading" | "closed" | "opening" | "here">("loading"); // the present, then the walk in
  const saved = waitingGift();
  const [item, setItem] = useState(view.see === "give" && saved?.to === view.to ? saved.item : "tulips");
  const [line, setLine] = useState<number | null>(null);
  const run = async (fn: string, args: Record<string, unknown>, say: Record<string, string> = {}) => {
    setBusy(true);
    const { data, error } = await rpc(fn, args);
    setBusy(false);
    if (error) { toast.error(Object.entries(say).find(([k]) => error.message.includes(k))?.[1] ?? FAILED); return null; }
    return data ?? true;
  };
  const middle = (c: ReactNode) => <div className="gi">{c}</div>;
  const later = (t: string) => <button className="gi-later" onClick={() => onView(null)}>{t}</button>;

  if (view.see === "open") {
    const mail = gifts.inbox.find((g) => g.id === view.id), from = who(got?.from ?? mail?.from ?? "");
    if (got && from) {
      const it = giftItem(got.item), canBack = !gifts.sentToday.includes(from.id);
      return middle(<>
        <h1>The {it.name.toLowerCase()} {it.many ? "are" : "is"} yours</h1>
        <div className="gi-pair"><PetHello petId={me.pet} tone={me.tone} wear={me.wear} hello={1} /></div>
        <p className="sb">{from.name} says</p><Say n={got.line} lang={got.language} />
        {canBack ? <><p className="sb gi-ask">Would you like to send {from.name} something too? You keep yours.</p>
          <button className="big" onClick={() => onView({ see: "give", to: from.id, back: true })}>Send one back</button>{later("Not today")}</>
          : <button className="big" style={{ marginTop: 22 }} onClick={() => onView(null)}>Done</button>}</>);
    }
    if (!mail || !from) return middle(<><h1>You’ve opened this one</h1><button className="big" style={{ marginTop: 22 }} onClick={() => onView(null)}>Back to Friends</button></>);
    if (mail.kind === "borrow") {
      const answer = async (yes: boolean) => { if (await run("borrow_answer", { _id: mail.id, _yes: yes })) { if (yes) toast(`${from.name} has it for a day.`); onView(null); await reload(); } };
      return middle(<>
        <h1>{from.name} asks you a favour</h1>
        <div className="gi-pair"><PetHello petId={from.pet} tone={from.tone} wear={from.wear} hello={1} /></div>
        <Say n={mail.item === "sneakers" ? 5 : 4} lang={mail.language} />
        <p className="sb gi-ask">It comes back to you by itself after one day.</p>
        <button className="big" disabled={busy} onClick={() => answer(true)}>Lend the {giftItem(mail.item ?? "").name.toLowerCase()}</button>
        <button className="gi-later" disabled={busy} onClick={() => answer(false)}>Not now</button></>);
    }
    // The present opens, your friend's animal walks in with the gift, jumps, and petals fall. Then what they said.
    const open = async () => {
      if (show !== "closed" || busy) return;
      const d = await run("gift_open", { _id: mail.id });
      if (!d) return;
      given.current = d;
      setShow("opening");
      scene.current?.open();
    };
    const here = () => { setShow("here"); scene.current?.celebrate(); void petals(); window.setTimeout(() => { setGot(given.current); void reload(); }, 3200); };
    return middle(<>
      <h1>{show === "here" ? `${from.name} brought you ${giftItem(given.current?.item ?? "").many ? "" : "a "}${giftItem(given.current?.item ?? "").name.toLowerCase()}` : `${from.name} sent you a gift`}</h1>
      <button type="button" className="gi-tap" aria-label="Open your gift" disabled={show !== "closed" || busy} onClick={open}>
        <Suspense fallback={<div className="gf-scene" />}>
          <GiftScene ref={scene} petId={from.pet} tone={from.tone} extras={from.wear ?? []} onReady={() => setShow((x) => (x === "loading" ? "closed" : x))} onOpened={here} />
        </Suspense>
        {show === "here" && given.current && <span className="gi-brought"><Pic item={given.current.item} tone={from.tone} /></span>}
      </button>
      {(show === "loading" || show === "closed") && <><button className="big" disabled={busy || show === "loading"} onClick={open}>{show === "loading" ? "One moment…" : "Open it"}</button>{later("Later")}</>}</>);
  }

  const to = who(view.to);
  if (!to) return middle(<button className="big" onClick={() => onView(null)}>Back to Friends</button>);

  if (view.see === "borrow") {
    const ask = async () => { if (await run("borrow_ask", { _to: to.id, _item: view.item, _language: giftLang(lang) }, { too_many: "That’s enough for today. Try again tomorrow." })) { toast(`Sent to ${to.name}.`); onView(null); await reload(); } };
    return middle(<>
      <h1>Ask {to.name} a favour</h1>
      <div className="gi-pair"><PetHello petId={me.pet} tone={me.tone} wear={me.wear} hello={0} /><span className="flip"><PetHello petId={to.pet} tone={to.tone} wear={to.wear} hello={0} /></span></div>
      <Say n={view.item === "sneakers" ? 5 : 4} lang={lang} />
      <p className="sb gi-ask">You wear {view.item === "sneakers" ? "them" : "it"} for a day. Then {view.item === "sneakers" ? "they go" : "it goes"} back to {to.name}.</p>
      <button className="big" disabled={busy} onClick={ask}>Ask {to.name}</button>{later("Not today")}</>);
  }

  const welcome = gifts.welcome.includes(to.id), words = Math.min(NEED, gifts.words), wrapped = welcome || words >= NEED;
  const lines = linesFor(welcome, view.back), said = line ?? lines[0];
  const items = GIFT_ITEMS.filter((i) => !i.own || gifts.mine.includes(i.id)), pick = items.find((i) => i.id === item) ?? items[0];
  const send = async () => {
    const done = await run("gift_send", { _to: to.id, _item: pick.id, _line: said, _language: giftLang(lang) }, { already_today: `You already sent ${to.name} a gift today.`, not_wrapped: "Learn 5 words first, then it’s wrapped." });
    if (!done) return;
    keep(null); void petals(); toast(`Your gift is on its way to ${to.name}.`); onView(null); await reload();
  };
  return <div className="gi give">
    <div className="fr-top"><button className="rd" aria-label="Back" onClick={() => onView(null)}>‹</button><div><h1>{welcome ? `Welcome ${to.name}` : `A gift for ${to.name}`}</h1><p className="sb">You keep yours</p></div></div>
    <div className="gi-grid">{items.map((i) => <button key={i.id} aria-pressed={i.id === pick.id} onClick={() => setItem(i.id)}><Pic item={i.id} tone={me.tone} /><b>{i.name}</b></button>)}</div>
    {!wrapped ? <section className="cd gi-wrap"><img src="/gifts/p/present.webp" alt="" />
        <h2>{words} of {NEED} words</h2><p className="sb">Learn 5 words today, and it’s wrapped</p>
        <div className="bar"><i style={{ width: `${(words / NEED) * 100}%` }} /></div>
        <button className="big" onClick={() => { keep({ to: to.id, item: pick.id, back: view.back }); onLearn(); }}>{words ? "Learn the next words" : "Learn the words"}</button></section>
      : <><h2 className="gi-h">Add a few words</h2>
        <div className="fr-pick gi-lines" role="radiogroup" aria-label="Add a few words">{lines.map((n) => <button key={n} role="radio" aria-checked={n === said} onClick={() => setLine(n)}><b translate="no" lang={giftLang(lang)}>{giftLine(n, lang)}</b>{giftLang(lang) !== "en" && <span>{giftLine(n, "en")}</span>}</button>)}</div>
        <button className="big" disabled={busy} onClick={send}>Send it to {to.name}</button></>}
    {later("Not today")}
  </div>;
}
