// A gift link: /pro-chameleon?token=… The animal, its clothes and the Pro time come from the link.
// Made for one person (to_name) it shows their name and who it is from, works once, and ends with
// "Add … as a friend". Without a name it is an open giveaway that anyone can claim once.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePet } from "@/contexts/PetContext";
import { getPetById } from "@/lib/pets";
import { proGiftName } from "@/lib/proLength";
import { useCookieGap } from "@/components/gift/useCookieGap";
import type { GiftSceneHandle } from "@/components/pets/GiftScene";
import { Seo } from "@/components/Seo";
import "./discover.css";
import "./black.css";
import "./gift-one.css";

const GiftScene = lazy(() => import("@/components/pets/GiftScene"));

// These functions are newer than the generated types.
const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;

type Phase = "loading" | "invalid" | "closed" | "opening" | "opened" | "claiming" | "claimed";
interface Info { pet: string; extras: string[]; days: number | null; to: string | null; from: string | null; mine: boolean; friends: boolean }

const WHY: Record<string, string> = {
  not_found: "We can’t find this gift. Please check the link.",
  inactive: "This gift isn’t open any more.",
  taken: "Somebody has already opened this gift.",
  already_claimed: "You already had this gift, and its Pro time is over.",
  not_signed_in: "Please sign in to keep your gift.",
};
const FAILED = "That didn’t work. Please try again.";

async function petals() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const confetti = (await import("canvas-confetti")).default;
    const drop = (x: number) => confetti({ particleCount: 26, angle: 270, spread: 70, startVelocity: 14, gravity: 0.55, ticks: 320, drift: x < 0.5 ? 0.3 : -0.3, scalar: 1.25, origin: { x, y: -0.08 }, shapes: ["circle", "star"], colors: ["#FF9CC4", "#FFD0E2", "#FFFFFF", "#E77CAE"] });
    drop(0.2); drop(0.8);
    window.setTimeout(() => drop(0.5), 350);
  } catch { /* only for show */ }
}

export default function ProChameleonClaim() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { addToCollection, setActivePet, loadWear } = usePet();
  const token = params.get("token") ?? "";
  const scene = useRef<GiftSceneHandle>(null);
  const cookieGap = useCookieGap(); // room for the cookie box, so it never covers the button

  const [phase, setPhase] = useState<Phase>("loading");
  const [info, setInfo] = useState<Info | null>(null);
  const [ready, setReady] = useState(false);
  const [flowers, setFlowers] = useState(false);
  const [keptPro, setKeptPro] = useState(false);
  const [friend, setFriend] = useState<"no" | "busy" | "yes">("no");
  const [error, setError] = useState("");
  const party = useRef(false); // they kept it a moment ago: celebrate as soon as the animal is standing there

  const pet = getPetById(info?.pet ?? "chameleon") ?? getPetById("chameleon")!;
  const name = pet.name.toLowerCase();
  const back = `/pro-chameleon?token=${token}&claim=1`;

  useEffect(() => {
    if (authLoading || info) return;
    if (!token) { setError(WHY.not_found); setPhase("invalid"); return; }
    let on = true;
    void rpc("preview_pro_chameleon_link", { _token: token }).then(({ data, error: e }) => {
      if (!on) return;
      if (e || !data?.ok) { setError(WHY[data?.error ?? ""] ?? FAILED); setPhase("invalid"); return; }
      const mine = !!data.mine && params.get("claim") !== "1";
      setInfo({ pet: data.pet_id ?? "chameleon", extras: data.accessories ?? [], days: data.days ?? null, to: data.to_name ?? null, from: data.from_name ?? null, mine, friends: !!data.friends });
      if (data.friends) setFriend("yes");
      setFlowers(mine);
      setPhase(mine ? "claimed" : "closed");
    });
    return () => { on = false; };
  }, [token, authLoading, info]); // eslint-disable-line react-hooks/exhaustive-deps

  const cheer = () => { scene.current?.celebrate(); void petals(); };

  const claim = async (standing: boolean) => {
    setPhase("claiming");
    setError("");
    const { data, error: e } = await rpc("claim_pro_chameleon_link", { _token: token });
    if (e || !data?.ok) {
      setError(WHY[data?.error ?? ""] ?? FAILED);
      setPhase(["taken", "inactive", "not_found", "already_claimed"].includes(data?.error) ? "invalid" : standing ? "opened" : "closed");
      return;
    }
    setKeptPro(!!data.kept_longer_pro);
    setPhase("claimed");
    void addToCollection(pet.id);
    void setActivePet(pet.id); // the animal they just got keeps them company
    void loadWear();
    if (standing) cheer(); else { party.current = true; scene.current?.open(); }
  };

  // Back from making an account (?claim=1): keep the gift without another tap.
  useEffect(() => {
    if (!user || !info || !ready || phase !== "closed" || params.get("claim") !== "1") return;
    void claim(false).then(() => setParams((p) => { const n = new URLSearchParams(p); n.delete("claim"); return n; }, { replace: true }));
  }, [user, info, ready, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = () => { if (phase === "closed" && ready) { setPhase("opening"); scene.current?.open(); } };
  const opened = () => {
    if (party.current) { party.current = false; cheer(); return; }
    setPhase((p) => (p === "opening" ? "opened" : p));
  };
  const addFriend = async () => {
    setFriend("busy");
    setError("");
    const { data, error: e } = await rpc("befriend_gift_sender", { _token: token });
    if (e || data !== true) { setFriend("no"); setError(FAILED); return; }
    setFriend("yes");
  };
  const start = async () => {
    const { data } = await supabase.from("profiles").select("onboarded, cef_level").eq("user_id", user?.id ?? "").maybeSingle();
    navigate((data as any)?.onboarded || (data as any)?.cef_level ? "/discover" : "/onboarding");
  };

  const to = info?.to ? `for ${info.to}` : "for you", hi = info?.to?.replace(/[^\p{L}\p{N}' -]/gu, "").trim();
  const pro = proGiftName(info?.days ?? null);
  const title = phase === "claimed" ? `It’s yours${info?.to ? `, ${info.to}` : ""}` : phase === "opened" || phase === "claiming" ? `A ${name} ${to}` : `A gift ${to}`;
  const Pro = pro.charAt(0).toUpperCase() + pro.slice(1);
  const canAdd = phase === "claimed" && !!info?.from && friend !== "yes";

  return (
    <div className="fh dk bk gf">
      <Seo title="A gift for you" description="Somebody sent you a gift on LinguaScript." path="/pro-chameleon" noindex />
      <main style={{ paddingBottom: cookieGap ? 24 + cookieGap : undefined }}>
        {phase === "loading" && <p className="gf-s" style={{ margin: "auto" }}>Getting your gift…</p>}
        {phase === "invalid" && <div style={{ margin: "auto", width: "100%" }}><h1>{error}</h1><div className="gf-do" style={{ marginTop: 28 }}><button className="big" onClick={() => navigate("/")}>Go to LinguaScript</button></div></div>}
        {info && phase !== "loading" && phase !== "invalid" && <>
          <h1>{title}</h1>
          <p className="gf-s">
            {phase === "closed" || phase === "opening" ? (info.from ? <>from <b>{info.from}</b></> : "")
              : phase === "claimed" ? (keptPro ? "You keep your own Pro, because it lasts longer." : info.mine ? (info.from ? <>from <b>{info.from}</b></> : "") : `${Pro} is switched on.`)
              : `With ${pro}. Both are free.`}
          </p>
          <div className="gf-box">
            {(phase === "opened" || phase === "claiming") && <span className="gf-say">Hi{hi ? ` ${hi}` : ""}!</span>}
            {phase === "claimed" && flowers && info.extras.includes("flowers") && <span className="gf-say" key="f">I brought you flowers.</span>}
            <button type="button" className="gf-tap" aria-label="Open your gift" disabled={phase !== "closed" || !ready} onClick={open}>
              <Suspense fallback={<div className="gf-scene" />}>
                <GiftScene ref={scene} petId={pet.id} extras={info.extras} opened={info.mine} onReady={() => setReady(true)} onOpened={opened} onFlowers={() => setFlowers(true)} />
              </Suspense>
            </button>
          </div>
          <div className="gf-do">
            {error && <p className="bad" role="alert">{error}</p>}
            {(phase === "closed" || phase === "opening") && <button className="big" disabled={!ready || phase === "opening"} onClick={open}>{ready ? "Open your gift" : "One moment…"}</button>}
            {(phase === "opened" || phase === "claiming") && (user
              ? <button className="big" disabled={phase === "claiming"} onClick={() => claim(true)}>{phase === "claiming" ? "One moment…" : `Keep my ${name}`}</button>
              : <><button className="big" onClick={() => navigate(`/auth?mode=signup&next=${encodeURIComponent(back)}`)}>Keep my {name}</button><p>You make a free account first. You don’t need a card.</p></>)}
            {phase === "claimed" && <>
              {friend === "yes" && info.from && <p>You and {info.from} are friends.</p>}
              {canAdd && <button className="big" disabled={friend === "busy"} onClick={addFriend}>Add {info.from} as a friend</button>}
              <button className={canAdd ? "pill" : "big"} onClick={start}>Start learning</button></>}
          </div>
        </>}
      </main>
    </div>
  );
}
