// Me (/profile). Your picture is your animal; the chameleon's colour is your level (src/lib/chameleonLevel.ts).
// Everything saves as you tap it.
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePet } from "@/contexts/PetContext";
import { getPetById } from "@/lib/pets";
import { useT } from "@/i18n";
import { LANGUAGES } from "@/lib/languages";
import { INTERESTS } from "@/lib/interests";
import { getGuestWords } from "@/lib/guestWords";
import { cleanLevel, levelColour, LEVEL_HEX, LEVELS6, ownName } from "@/lib/chameleonLevel";
import { track } from "@/lib/analytics";
import { YT_CONNECT_RETURN_PARAM } from "@/lib/youtubeConnect";
import { AccountPanel } from "@/components/AccountPanel";
import { EmailPreferencesSection } from "@/components/EmailPreferencesSection";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { MyLanguagesPanel } from "@/components/MyLanguagesPanel";
import { PageLoading } from "@/components/PageLoading";
import { PetGallery } from "@/components/pets/PetGallery";
import { PhoneBubbleSetting } from "@/components/PhoneBubbleSetting";
import { Seo } from "@/components/Seo";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { helloPicture } from "@/components/pets/PetHello";
import "./discover.css";
import "./black.css";

const GUEST_KEY = "ls.guestProfile.v1";
const STEPS = [50, 100, 200, 500, 1000, 2000, 3000, 5000, 10000, 20000];
const FIRST_LIKES = ["films", "travel", "music", "football", "cooking"];
const inApp = typeof window !== "undefined" && !!(window as any).ReactNativeWebView && /Android/i.test(navigator.userAgent);

interface P { display_name: string; native_language: string; school: string; interests: string[]; is_public: boolean; friend_code: string }
const EMPTY: P = { display_name: "", native_language: "en", school: "", interests: [], is_public: false, friend_code: "" };
type Box = "languages" | "emails" | "account" | "phone" | "name" | "school" | null;
const TITLE: Record<Exclude<Box, null>, string> = { languages: "My languages", emails: "Emails and reminders", account: "My account", phone: "Colour words on my phone", name: "What should we call you?", school: "Your school" };

export default function Profile() {
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setLang } = useT();
  const { learningLanguage } = useLanguage();
  const { activePet, petCollection, wear } = usePet();
  const lang = (learningLanguage || "fr").toLowerCase();

  const [p, setP] = useState<P>(EMPTY);
  const [ready, setReady] = useState(false);
  const [level, setLevel] = useState("a1");
  const [goal, setGoal] = useState(5);
  const [words, setWords] = useState<number | null>(null);
  const [box, setBox] = useState<Box>(params.has(YT_CONNECT_RETURN_PARAM) ? "account" : null);
  const [draft, setDraft] = useState("");
  const [gallery, setGallery] = useState(false);
  const [allLikes, setAllLikes] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      try {
        const g = JSON.parse(localStorage.getItem(GUEST_KEY) || "{}");
        setP({ ...EMPTY, display_name: g.displayName ?? "", native_language: g.nativeLanguage ?? "en", school: g.school ?? "", interests: Array.isArray(g.interests) ? g.interests.slice(0, 1) : [] });
        if (g.goal) setGoal(g.goal);
      } catch { /* start empty */ }
      setReady(true);
      return;
    }
    let on = true;
    supabase.from("profiles").select("display_name, native_language, school, interests, is_public, friend_code").eq("user_id", user.id).maybeSingle().then(({ data, error }) => {
      if (!on) return;
      if (error) toast.error("Your settings didn’t load. Please refresh the page.");
      const d = data as Partial<P> | null;
      if (d) setP({ display_name: d.display_name ?? "", native_language: d.native_language ?? "en", school: d.school ?? "", interests: Array.isArray(d.interests) ? d.interests.slice(0, 1) : [], is_public: !!d.is_public, friend_code: d.friend_code ?? "" });
      setReady(true);
    });
    return () => { on = false; };
  }, [user, authLoading]);

  const loadLanguage = useCallback(async () => {
    if (authLoading) return;
    if (!user) { setWords(getGuestWords().filter((w) => w.language === lang).length); return; }
    const [{ data: lp }, { data: prof }, { count }] = await Promise.all([
      (supabase as any).from("language_profiles").select("cefr_level, daily_word_goal").eq("user_id", user.id).eq("language", lang).maybeSingle(),
      supabase.from("profiles").select("cef_level, daily_word_goal").eq("user_id", user.id).maybeSingle(),
      supabase.from("saved_words").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("language", lang),
    ]);
    setLevel(cleanLevel(lp?.cefr_level ?? (prof as any)?.cef_level));
    setGoal(lp?.daily_word_goal ?? (prof as any)?.daily_word_goal ?? 5);
    setWords(count ?? 0);
  }, [user, authLoading, lang]);
  // Links that used to go to the settings page: /profile?open=languages
  useEffect(() => {
    if (!user || new URLSearchParams(window.location.search).get("open") !== "languages") return;
    setBox("languages");
    navigate("/profile", { replace: true });
  }, [user, navigate]);
  useEffect(() => { void loadLanguage(); }, [loadLanguage]);

  /** Shows the change at once, saves it, and puts the old value back if that fails. */
  const save = async (patch: Partial<P>) => {
    const before = p, after = { ...p, ...patch };
    setP(after);
    if (!user) {
      try {
        const old = JSON.parse(localStorage.getItem(GUEST_KEY) || "{}");
        localStorage.setItem(GUEST_KEY, JSON.stringify({ ...old, displayName: after.display_name, nativeLanguage: after.native_language, school: after.school, interests: after.interests }));
      } catch { /* private window */ }
    } else {
      const { error } = await supabase.from("profiles").update({ ...patch, ...("school" in patch ? { school: patch.school || null } : {}) } as any).eq("user_id", user.id);
      if (error) { setP(before); toast.error("That didn’t save. Please try again."); return; }
    }
    if (patch.native_language) setLang(patch.native_language);
  };
  const saveGoal = async (n: number) => {
    const before = goal;
    setGoal(n);
    if (!user) { try { localStorage.setItem(GUEST_KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(GUEST_KEY) || "{}"), goal: n })); } catch { /* private window */ } return; }
    const r = await Promise.all([
      supabase.from("profiles").update({ daily_word_goal: n } as any).eq("user_id", user.id),
      (supabase as any).from("language_profiles").update({ daily_word_goal: n }).eq("user_id", user.id).eq("language", lang),
    ]);
    if (r.some((x: any) => x.error)) { setGoal(before); toast.error("That didn’t save. Please try again."); }
  };
  const invite = async () => {
    if (!user || !p.friend_code) { navigate(user ? "/friends" : "/auth?mode=signup&next=/friends"); return; }
    const url = `${window.location.origin}/friends?addFriend=${p.friend_code}`, text = `I’m learning ${ownName(lang)} with LinguaScript. Do you want to learn with me?`;
    track("friend_invite_shared", { language: lang });
    if (navigator.share) { try { await navigator.share({ title: "LinguaScript", text, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast("Link copied. Send it to a friend."); } catch { navigate("/friends"); }
  };

  if (authLoading || !ready) return <PageLoading />;

  const colour = levelColour(level), pet = getPetById(activePet ?? "chameleon") ?? getPetById("chameleon")!, isCham = pet.id === "chameleon";
  const n = words ?? 0, target = STEPS.find((s) => s > n) ?? n;
  const mine = p.interests[0];
  const likes = allLikes ? INTERESTS : [...new Set([mine, ...FIRST_LIKES])].slice(0, 5).map((id) => INTERESTS.find((i) => i.id === id)).filter(Boolean) as typeof INTERESTS;
  const goals = [1, 3, 5, 10, 15].includes(goal) ? [1, 3, 5, 10, 15] : [3, 5, 10, 15, goal].sort((a, b) => a - b);
  const ask = (b: "name" | "school") => { setDraft(b === "name" ? p.display_name : p.school); setBox(b); };
  const close = () => { if (box === "languages") void loadLanguage(); setBox(null); };

  return (
    <div className="fh dk bk">
      <Seo title="Me" description="Your animal, your level and your settings." path="/profile" noindex />
      <main className="in">
        <div className="hd"><h1>Me</h1><FilmTopLinks /><button className="pill" translate="no" data-tour="settings-learning" onClick={() => (user ? setBox("languages") : navigate("/onboarding"))}>{ownName(lang)}</button></div>

        <section className="cd">
          <div className="who">
            <button className="face" style={{ ["--c" as string]: LEVEL_HEX[colour] }} aria-label="Choose your animal" onClick={() => setGallery(true)}>
              {wear[pet.id]?.length ? <img src={`${helloPicture(pet.id, colour, wear[pet.id])}-still.webp`} alt="" width={240} height={240} /> : isCham ? <img src={`/pets/cham-${colour}.webp`} alt="" width={520} height={254} /> : <img className="sq" src={`/pets/thumbs/${pet.id}.webp`} alt="" />}
            </button>
            <div><h2>{p.display_name || "Hello"}</h2><p className="sb">Learning <span translate="no">{ownName(lang)}</span></p><p style={{ fontWeight: 900, marginTop: 4 }}>Level {level.toUpperCase()}</p></div>
          </div>
          <div className="lv6" aria-hidden>{LEVELS6.map((l) => <span key={l} className={l === level ? "now" : ""}><i style={{ background: LEVEL_HEX[levelColour(l)] }} />{l.toUpperCase()}</span>)}</div>
          <p className="sb" style={{ marginTop: 8 }}>{colour === "green" ? "Your colour is green. You made it to C1." : `Your ${isCham ? "chameleon turns" : "circle turns"} ${colour === "red" ? "orange at B1" : "green at C1"}`}</p>
        </section>

        <section className="cd">
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><h2 style={{ flex: 1 }} translate="no">{ownName(lang)}</h2><b style={{ fontSize: 27, fontWeight: 900, lineHeight: 1 }}>{words === null ? "–" : n}</b><b className="sb" style={{ fontWeight: 900 }}>of {target} words</b></div>
          <div className="bar" style={{ marginTop: 12 }}><i style={{ width: `${target ? Math.min(100, (n / target) * 100) : 0}%` }} /></div>
        </section>

        <button className="big" style={{ marginBottom: 18 }} onClick={invite}>Invite a friend</button>

        <section className="cd"><h2>Words a day</h2><p className="sb">5 is a good place to start</p>
          <div className="n5">{goals.map((g) => <button key={g} className="pill" aria-pressed={g === goal} aria-label={`${g} words a day`} onClick={() => saveGoal(g)}>{g}</button>)}</div></section>

        <section className="cd"><h2>What do you like?</h2><p className="sb">We use it to pick films</p>
          <div className="wr" style={{ marginTop: 14 }}>
            {likes.map((i) => <button key={i.id} className="pill" aria-pressed={mine === i.id} onClick={() => save({ interests: [i.id] })}>{i.label}</button>)}
            {!allLikes && <button className="pill" onClick={() => setAllLikes(true)}>All {INTERESTS.length}</button>}
          </div></section>

        {user && <section className="cd who"><div style={{ flex: 1 }}><h2 style={{ fontSize: 22 }}>Public account</h2><p className="sb">Friends can see your progress. Never your videos.</p></div>
          <button className="sw" role="switch" aria-checked={p.is_public} aria-label="Public account" onClick={() => save({ is_public: !p.is_public })} /></section>}

        <div className="cd ls">
          <button onClick={() => ask("name")}><span>My name</span><em>{p.display_name || "Add"}</em></button>
          <button onClick={() => setGallery(true)}><span>My animals</span><em>{petCollection.length}</em></button>
          <label data-tour="settings-native"><span>I speak</span><em translate="no">{ownName(p.native_language)}</em>
            <select aria-label="I speak" value={p.native_language} onChange={(e) => save({ native_language: e.target.value })}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{ownName(l.code)}</option>)}</select></label>
          {user && <button onClick={() => setBox("languages")}><span>My languages and level</span></button>}
          <button onClick={() => ask("school")}><span>My school</span><em>{p.school || "Add"}</em></button>
          <Link to="/classes"><span>My classes</span></Link>
          {inApp && <button onClick={() => setBox("phone")}><span>Colour words on my phone</span></button>}
          {user && <button onClick={() => setBox("emails")}><span>Emails and reminders</span></button>}
          {user && <button onClick={() => setBox("account")}><span>My account</span></button>}
          {user ? <button onClick={async () => { await signOut(); navigate("/"); }}><span>Sign out</span></button>
            : <Link to="/auth?next=/profile"><span>Sign in to keep your words</span></Link>}
        </div>
      </main>
      <FilmTabs />

      <Dialog open={!!box} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[88vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto rounded-3xl">
          <DialogHeader><DialogTitle>{box && TITLE[box]}</DialogTitle></DialogHeader>
          {box === "languages" && <MyLanguagesPanel nativeLanguage={p.native_language} />}
          {box === "emails" && user && <EmailPreferencesSection userId={user.id} />}
          {box === "account" && <AccountPanel language={lang} interests={p.interests} />}
          {box === "phone" && <PhoneBubbleSetting />}
          {(box === "name" || box === "school") && (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(box === "name" ? { display_name: draft.trim() } : { school: draft.trim() }); setBox(null); }}>
              <Input autoFocus value={draft} maxLength={60} aria-label={TITLE[box]} onChange={(e) => setDraft(e.target.value)} className="h-12 text-base" />
              <Button type="submit" className="h-12 w-full rounded-full bg-[#34C759] text-base font-black text-black hover:bg-[#3ad664]">Save</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <PetGallery open={gallery} onClose={() => setGallery(false)} level={level} />
    </div>
  );
}
