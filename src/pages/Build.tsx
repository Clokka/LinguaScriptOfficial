// /build: make a LinguaScript. The third step of the method: learn the words, see the words, use the words.
// 1. The chameleon asks something. You answer by putting word tiles in order (or by saying it).
// 2. "And you?": swap one piece so the sentence is about you. Your own words get a gentle AI check.
// 3. It is saved in your account, and the words you used move up a colour.
// /build?view=mine lists every LinguaScript you made. /build?lang=fr&phrase=fr-a1-02 opens one (the extension links here).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mic, X } from "lucide-react";
import { phrasesFor, type EssentialPhrase } from "@linguascript/core/phrases";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { Seo } from "@/components/Seo";
import { playDing } from "@/lib/sound";
import { track } from "@/lib/analytics";
import { toast } from "sonner";
import { normalizeToken } from "@/lib/vocab";
import { loadPillarDeck, loadMe, checkLinguaScript, promoteUsedWord, tokenize, usesWord, type PillarDeck, type Me } from "@/lib/pillars";
import { ANDYOU, askFor, bare, extraTiles, loadMine, nextPhrase, saveMine, SCRIPT_LANGS, type MyScript } from "@/lib/linguaScriptBook";
import { ownName } from "@/lib/chameleonLevel";
import "./discover.css";
import "./black.css";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const mix = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const wait = <T,>(p: Promise<T>, ms: number) => Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
const RANK = ["red", "orange", "gold", "green"];

/** A tile takes the colour of its least known word. Tiny words (je, de, y) stay white. */
function tileColour(deck: PillarDeck | null, t: string) {
  const c = tokenize(t).filter((x) => x.word && normalizeToken(x.text).length > 2).map((x) => deck?.colours.get(normalizeToken(x.text)) ?? "red");
  return c.sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b))[0] ?? "";
}

export default function Build() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { learningLanguage } = useLanguage();
  const [params, setParams] = useSearchParams();
  const lang = (params.get("lang") || learningLanguage || "fr").toLowerCase();
  const ready = SCRIPT_LANGS.includes(lang);
  const [deck, setDeck] = useState<PillarDeck | null>(null);
  const [mine, setMine] = useState<MyScript[] | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [phrase, setPhrase] = useState<EssentialPhrase | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (authLoading || !ready) return;
    let on = true;
    setMine(null); setPhrase(null);
    if (user) { loadPillarDeck(user.id, lang).then((d) => on && setDeck(d)); loadMe(user.id).then((m) => on && setMe(m)); }
    loadMine(user?.id, lang).then((m) => on && setMine(m));
    return () => { on = false; };
  }, [user, authLoading, lang, ready]);

  const pick = useCallback((list: MyScript[]) => nextPhrase(lang, deck ? deck.byKey.keys() : [], new Set(list.map((m) => m.phrase))) ?? null, [lang, deck]);
  const asked = params.get("phrase");
  useEffect(() => {
    if (phrase || !mine || (user && !deck)) return;
    setPhrase(phrasesFor(lang).find((p) => p.id === asked) ?? pick(mine));
  }, [phrase, mine, deck, user, lang, asked, pick]);

  const close = () => navigate("/flashcards");
  if (!ready) return (
    <Page><Top close={close} step={3} />
      <Says text="LinguaScript" en={`LinguaScripts are ready in Français and Español for now, not in ${ownName(lang)} yet.`} />
      <img className="cm" src="/pets/cham-orange.webp" alt="" width={520} height={254} />
      <div className="ft"><button className="big" onClick={close}>Back to my words</button></div>
    </Page>
  );
  if (params.get("view") === "mine") return <Mine lang={lang} list={mine} onMake={() => { setPhrase(null); setParams({ lang }); }} />;
  if (!phrase || !mine) return <Page><Top close={close} step={3} /><p className="nt" role="status">Getting your words…</p></Page>;
  return (
    <Page>
      <Make key={`${phrase.id}-${round}`} phrase={phrase} lang={lang} deck={deck} me={me} userId={user?.id} mine={mine} close={close}
        onSaved={(m) => setMine([m, ...mine])}
        onAgain={() => {
          if (user) loadPillarDeck(user.id, lang).then(setDeck);
          setParams({ lang }, { replace: true });
          setPhrase(pick(mine)); setRound((r) => r + 1); window.scrollTo(0, 0);
        }} />
    </Page>
  );
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="fh dk bk make"><Seo title="Make a LinguaScript" description="Answer the chameleon with your own saved words." path="/build" noindex /><main className="in">{children}</main></div>
);
const Top = ({ close, step }: { close: () => void; step: number }) => (
  <div className="tp"><button className="rd" aria-label="Close" onClick={close}><X size={20} strokeWidth={3} aria-hidden /></button>
    <ol aria-label="The three steps">{["Learn", "See", "Use"].map((t, i) => <li key={t} className={i + 1 === step ? "now" : ""} aria-current={i + 1 === step ? "step" : undefined}>{t}</li>)}</ol></div>
);
const Says = ({ text, en }: { text: string; en: string }) => <div className="bb"><b translate="no">{text}</b><span>{en}</span></div>;

function Make({ phrase, lang, deck, me, userId, mine, close, onSaved, onAgain }: {
  phrase: EssentialPhrase; lang: string; deck: PillarDeck | null; me: Me | null; userId?: string; mine: MyScript[];
  close: () => void; onSaved: (m: MyScript) => void; onAgain: () => void;
}) {
  const want = useMemo(() => phrase.parts.map(([t]) => bare(t)), [phrase]);
  const tiles = useMemo(() => mix([...want, ...extraTiles(lang, phrase)]), [want, lang, phrase]);
  const slot = phrase.swap ? phrase.parts.find(([, r]) => r === phrase.swap!.role)?.[0] : undefined;
  const [step, setStep] = useState<"tiles" | "you" | "done">("tiles");
  const [put, setPut] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [bad, setBad] = useState(false);
  const [misses, setMisses] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);
  const [own, setOwn] = useState("");
  const [busy, setBusy] = useState(false);
  const [fixed, setFixed] = useState<{ text: string; translation: string; say: string } | null>(null);
  const [out, setOut] = useState({ text: phrase.text, translation: phrase.en });
  const [moved, setMoved] = useState(false);
  const [rec, setRec] = useState(false);
  const live = useRef<any>(null), up = useRef(true);
  useEffect(() => { up.current = true; return () => { up.current = false; try { live.current?.abort(); } catch { /* not listening */ } }; }, []);

  const right = () => { playDing(); setBad(false); setNote(""); track("linguascript_built", { language: lang, phrase: phrase.id, misses }); setStep("you"); };
  const check = () => {
    if (put.map((i) => tiles[i]).join("|") === want.join("|")) return right();
    const n = misses + 1;
    setMisses(n); setBad(true);
    if (n < 2) return setNote("Nearly. Try another order.");
    setNote("Here it is. Tap Check when you’ve read it.");
    const left = tiles.map((_, i) => i);
    setPut(want.map((w) => left.splice(left.findIndex((i) => tiles[i] === w), 1)[0]));
  };

  const SR = typeof window !== "undefined" ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  const speak = () => {
    if (rec) { live.current?.stop(); return; }
    const r = new SR();
    live.current = r; r.lang = lang === "es" ? "es-ES" : "fr-FR"; r.maxAlternatives = 4;
    r.onresult = (e: any) => {
      const heard = Array.from(e.results[0] as ArrayLike<{ transcript: string }>).map((a) => a.transcript);
      const goal = want.map(fold);
      if (heard.some((h) => goal.every((g) => ` ${fold(h)} `.includes(` ${g} `) || fold(h) === fold(phrase.text)))) right();
      else { setBad(true); setNote(`I heard “${heard[0]}”. You can try again, or use the words.`); }
    };
    r.onerror = (e: any) => { if (up.current && e.error !== "aborted") { setBad(true); setNote(e.error === "not-allowed" ? "The microphone is off for this site." : "I didn’t hear that. Try again?"); } };
    r.onend = () => up.current && setRec(false);
    setBad(false); setNote("I’m listening…"); setRec(true);
    try { r.start(); } catch { setRec(false); }
  };

  const typed = own.trim().replace(/\s+/g, " ").slice(0, 60);
  const piece = typed || choice;
  const tail = slot?.match(/[\s?!.]+$/)?.[0] ?? "";
  const text = slot && piece ? phrase.text.replace(slot, /[?!.]$/.test(piece) ? piece : piece + tail) : phrase.text;

  const save = async (t: string, translation: string) => {
    setBusy(true);
    const kept = await saveMine(userId, lang, phrase, t, translation);
    // The words move up a colour the first time you make this one. New ones join your red words.
    if (userId && deck && !mine.some((m) => m.phrase === phrase.id)) {
      await Promise.all(phrase.keys.map(async (k) => {
        const forms = k.split("|");
        if (!forms.some((f) => usesWord(t, f))) return; // swapped out for your own words
        const row = forms.map((f) => deck.byKey.get(normalizeToken(f))).find(Boolean);
        if (row) { setMoved(true); return void (await promoteUsedWord(userId, row)); }
        if (normalizeToken(forms[0]).length < 3) return;
        await supabase.from("saved_words").upsert({ user_id: userId, word: forms[0].toLowerCase(), language: lang, translation: "", context: t, ipa: "", pronunciation: "", state: "red" } as any,
          { onConflict: "user_id,word,language", ignoreDuplicates: true });
      }));
      window.dispatchEvent(new Event("ls:words-saved"));
    }
    track("linguascript_saved", { language: lang, phrase: phrase.id, changed: t !== phrase.text });
    if (!up.current) return;
    if (userId && !kept) toast("Saved on this device. We’ll add it to your account next time.");
    setBusy(false); setOut({ text: t, translation }); setStep("done"); playDing();
    onSaved({ text: t, translation, phrase: phrase.id, at: new Date().toISOString() });
    window.scrollTo(0, 0);
  };
  const finish = async () => {
    if (text === phrase.text) return save(text, phrase.en);
    setBusy(true);
    const r = await wait(checkLinguaScript({ language: lang, nativeLanguage: me?.nativeLanguage || "en", redWords: phrase.keys.map((k) => ({ word: k.split("|")[0] })), greenWords: [], interest: me?.interests[0] || "travel", about: phrase.fn, text }), 9000);
    if (!up.current) return;
    setBusy(false);
    // Only your own words can need a fix; the ready-made pieces are already right.
    if (typed && r?.corrected && fold(r.corrected) !== fold(text)) return setFixed({ text: r.corrected, translation: r.translation, say: r.feedback });
    void save(text, r?.translation || "");
  };

  if (step === "done") return (
    <>
      <Top close={close} step={3} />
      <div className="bx" style={{ marginTop: 26 }}>
        <p className="sb">{mine.length > 1 ? `Your LinguaScripts: ${mine.length}` : "Your first LinguaScript"}</p>
        <p className="full" translate="no" style={{ marginTop: 8 }}>{out.text}</p>
        {out.translation && <p className="sb" style={{ marginTop: 6 }}>{out.translation}</p>}
      </div>
      <img className="cm yes" src="/pets/cham-orange.webp" alt="" width={520} height={254} />
      <p className="nt">{!userId ? "Make a free account to keep it." : moved ? "The words you used moved up a colour." : "It’s saved with your words."}</p>
      <div className="ft" style={{ flexWrap: "wrap" }}>
        {userId ? <button className="big" onClick={onAgain}>Make another</button> : <Link className="big" to="/auth?mode=signup&next=/build">Keep it</Link>}
        {!userId && <button className="big wh" onClick={onAgain}>Make another</button>}
        {userId && <Link className="big wh" to={`/build?view=mine&lang=${lang}`}>My LinguaScripts</Link>}
      </div>
    </>
  );

  if (step === "you") {
    const [q, en] = slot ? ANDYOU[lang] : askFor(phrase);
    const cut = slot && piece ? text.indexOf(piece) : slot ? text.indexOf(slot) : -1, len = (piece ?? slot ?? "").length;
    return (
      <>
        <Top close={close} step={3} />
        <Says text={q} en={en} />
        <img className="cm" src="/pets/cham-orange.webp" alt="" width={520} height={254} />
        <div className="bx">
          <p className="full" translate="no">{fixed ? fixed.text : cut >= 0 ? <>{text.slice(0, cut)}<mark>{text.slice(cut, cut + len)}</mark>{text.slice(cut + len)}</> : text}</p>
          {!piece && !fixed && <p className="sb" style={{ marginTop: 6 }}>{phrase.en}</p>}
          {fixed && <p className="sb" style={{ marginTop: 6 }}>{fixed.translation || fixed.say}</p>}
        </div>
        {fixed ? <p className="nt">{fixed.say || "A small fix, so it sounds right."}</p> : slot && (
          <>
            <div className="wr pool" translate="no">{phrase.swap!.options.map((o) => <button key={o} className={`tl ${tileColour(deck, o)}`} aria-pressed={choice === o} onClick={() => { setChoice(choice === o ? null : o); setOwn(""); }}>{o}</button>)}</div>
            <input className="own" value={own} maxLength={60} placeholder="Or write your own words" aria-label="Your own words" translate="no" onChange={(e) => { setOwn(e.target.value); setChoice(null); }} onKeyDown={(e) => e.key === "Enter" && !busy && void finish()} />
          </>
        )}
        <div className="ft">
          {fixed && <button className="big wh" disabled={busy} onClick={() => setFixed(null)}>Change it</button>}
          <button className="big" disabled={busy} onClick={() => (fixed ? void save(fixed.text, fixed.translation) : void finish())}>{busy ? "One moment…" : "Save it"}</button>
        </div>
      </>
    );
  }

  const [q, en] = askFor(phrase);
  return (
    <>
      <Top close={close} step={3} />
      <Says text={q} en={en} />
      <img className="cm" src="/pets/cham-orange.webp" alt="Your chameleon" width={520} height={254} />
      <div className="bx">
        <p className="sb" style={{ margin: 0 }}>{phrase.en}</p>
        <div className="wr" translate="no" aria-label="Your answer">
          {put.map((i, at) => <button key={i} className={`tl ${tileColour(deck, tiles[i])}`} aria-label={`Take out ${tiles[i]}`} onClick={() => { setPut(put.filter((_, x) => x !== at)); setNote(""); }}>{tiles[i]}</button>)}
          {put.length < want.length && <span className="gap" aria-hidden />}
        </div>
      </div>
      <div className="wr pool" translate="no">{tiles.map((t, i) => <button key={i} className={`tl ${tileColour(deck, t)}${put.includes(i) ? " off" : ""}`} onClick={() => { setPut([...put, i]); setNote(""); setBad(false); }}>{t}</button>)}</div>
      <p className={`nt${bad ? " bad" : ""}`} role="status">{note || "Tap the words in order"}</p>
      <div className="ft">
        {SR && <button className={`rd${rec ? " rec" : ""}`} aria-label={rec ? "Stop listening" : "Say it"} aria-pressed={rec} onClick={speak}><Mic size={25} strokeWidth={2.6} aria-hidden /></button>}
        <button className="big" disabled={!put.length} onClick={check}>Check</button>
      </div>
    </>
  );
}

function Mine({ lang, list, onMake }: { lang: string; list: MyScript[] | null; onMake: () => void }) {
  return (
    <div className="fh dk bk"><Seo title="My LinguaScripts" description="Every LinguaScript you made." path="/build" noindex />
      <main className="in">
        <div className="hd"><h1>My LinguaScripts</h1><Link className="rd" to="/flashcards" aria-label="Close"><X size={20} strokeWidth={3} aria-hidden /></Link></div>
        {!list ? <p className="nt" role="status">Loading…</p> : !list.length && <div className="cd"><h2>None yet</h2><p className="sb">A LinguaScript is a sentence you make from words you saved.</p></div>}
        {list?.map((s) => <div className="cd mine" key={s.at + s.text}><p translate="no">{s.text}</p>{s.translation && <div className="sb">{s.translation}</div>}</div>)}
        <button className="big" onClick={onMake}>{list?.length ? "Make another" : "Make one"}</button>
      </main>
    </div>
  );
}
