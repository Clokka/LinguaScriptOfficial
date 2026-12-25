import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { GiftUnboxScene, type GiftUnboxHandle } from "@/components/pets/GiftUnboxScene";
import { claimFreeChameleon, rememberFreeChameleon } from "@/lib/freeChameleon";
import { usePet } from "@/contexts/PetContext";
import { useAuth } from "@/hooks/useAuth";
import { track } from "@/lib/analytics";
import { DECK } from "@/lib/deck-colors";
import { MagneticButton } from "@/components/landing/MagneticButton";

/**
 * The free chameleon.
 *
 * Delight first, friction second: the present opens and the chameleon appears
 * for anyone, signed in or not. Only keeping him requires an account.
 *
 * Reuses GiftUnboxScene (Present.glb + confetti) rather than recreating the
 * unboxing, and claims through the claim_free_pet RPC, which is idempotent and
 * records a pet_gift_links row so the gift shows up in /admin.
 */
const PET_ID = "chameleon";
const PET_GLB = "/pets/Chameleon_Animations.glb";

type Phase = "closed" | "opening" | "opened" | "claimed";

/** returnTo: the page this sits on; auth bounces back there to finish the claim. */
export const FreeChameleonGift = ({ returnTo = "/thechameleonmethod", festive = false, fromFriend = false, onNext }: { returnTo?: string; festive?: boolean; fromFriend?: boolean; onNext?: () => void }) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { addToCollection } = usePet();

  const sceneRef = useRef<GiftUnboxHandle>(null);
  const [phase, setPhase] = useState<Phase>("closed");
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sceneReady, setSceneReady] = useState(false);

  const claim = async () => {
    setClaiming(true);
    setError(null);
    const { error: claimError } = await claimFreeChameleon();
    setClaiming(false);
    if (claimError) {
      setError("We couldn't add your chameleon just now. Please try again.");
      return;
    }
    await addToCollection(PET_ID);
    setPhase("claimed");
  };

  // Returning from auth with ?claim=chameleon — finish what they started.
  useEffect(() => {
    if (authLoading || !user) return;
    if (params.get("claim") !== PET_ID) return;
    setPhase("opened");
    void claim().then(() => {
      // Drop the param so a refresh doesn't re-run the claim.
      params.delete("claim");
      setParams(params, { replace: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user]);

  // Claimed straight after sign-in: open the box so he's standing there, not a shut present.
  useEffect(() => {
    if (phase === "claimed" && sceneReady) sceneRef.current?.open();
  }, [phase, sceneReady]);

  const open = () => {
    if (phase !== "closed" || !sceneReady) return;
    setPhase("opening");
    sceneRef.current?.open?.();
  };

  const keep = () => {
    rememberFreeChameleon();
    navigate(`/auth?next=${encodeURIComponent(`${returnTo}?claim=${PET_ID}`)}`);
  };

  // /gift, from Instagram (GiftJourney): same colours as the story, one button,
  // and everything fits above the cookie box so the button is never hidden.
  if (festive) {
    const out = phase === "opened" || phase === "claimed";
    const size = Math.max(170, Math.min(340, window.innerHeight - 405, window.innerWidth - 32));
    const next = () => {
      track("gift_opened", { signed_in: !!user, from_friend: fromFriend });
      // Kept on this device; PetProvider puts him in the account at sign-in.
      rememberFreeChameleon();
      if (user) void claim();
      onNext?.();
    };
    return (
      <>
        {/* the green hill from the story; its top sits under his feet */}
        <div aria-hidden style={{ position: "absolute", left: "50%", top: 108 + size * 0.66, width: "260vw", height: "260vh", transform: "translateX(-50%)", borderRadius: "50%", background: "#34C759" }} />
        <div className="in" style={{ alignItems: "center", gap: 0, paddingTop: 24 }}>
          <h1 aria-live="polite">{out ? <>Meet your<br />chameleon</> : fromFriend ? <>A present<br />from a friend</> : <>A present<br />for you</>}</h1>
          <div onClick={open} style={{ marginTop: 4, cursor: phase === "closed" ? "pointer" : "default", width: size, height: size }}>
            <GiftUnboxScene
              ref={sceneRef}
              petGlb={PET_GLB}
              size={size}
              hideGround
              calm
              zoom={1.14}
              petYaw={1.15}
              flatPet="/pets/chameleon-side.png"
              onReady={() => setSceneReady(true)}
              onOpenComplete={() => setPhase((p) => (p === "opening" ? "opened" : p))}
            />
          </div>
          {phase === "closed" && <button className="big white" disabled={!sceneReady} onClick={open}>{sceneReady ? "Open it" : "One second…"}</button>}
          {out && <button className="big white" onClick={next}>Teach him 3 words</button>}
          {error && <p role="alert" className="bad" style={{ marginTop: 14 }}>{error}</p>}
        </div>
      </>
    );
  }

  return (
    <div className="text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.35em] text-white/40 mb-4">
        A gift to start with
      </p>
      <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] mb-4">
        Take the chameleon.
        <br />
        <span style={{ color: DECK.green }}>He's free.</span>
      </h2>
      <p className="text-white/45 max-w-md mx-auto mb-10">
        Your companion wears your progress — red when a scene is full of
        strangers, green once you've earned it.
      </p>

      <div
        className="mx-auto mb-8 flex items-center justify-center"
        data-cursor="hot"
        role="button"
        tabIndex={0}
        onClick={open}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open()}
        style={{ cursor: phase === "closed" ? "pointer" : "default", width: 320, height: 320 }}
      >
        <GiftUnboxScene
          ref={sceneRef}
          petGlb={PET_GLB}
          size={320}
          onReady={() => setSceneReady(true)}
          onOpenComplete={() => setPhase((p) => (p === "opening" ? "opened" : p))}
        />
      </div>

      <AnimatePresence mode="wait">
        {phase === "closed" && (
          <motion.div key="cta" exit={{ opacity: 0, y: -8 }}>
            <MagneticButton
              onClick={open}
              disabled={!sceneReady}
              className="px-8 py-4 rounded-xl font-bold text-lg text-[#08080B] disabled:opacity-60"
              style={{ backgroundColor: DECK.green }}
            >
              {sceneReady ? "Open your gift" : "Wrapping your gift…"}
            </MagneticButton>
          </motion.div>
        )}

        {phase === "opened" && !user && (
          <motion.div
            key="signup"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <p className="text-white/70">Create a free account to keep him.</p>
            <MagneticButton
              onClick={keep}
              className="px-8 py-4 rounded-xl font-bold text-lg text-[#08080B]"
              style={{ backgroundColor: DECK.green }}
            >
              Keep my chameleon
            </MagneticButton>
            <p className="text-xs text-white/30">Free forever · No card required</p>
          </motion.div>
        )}

        {phase === "opened" && user && (
          <motion.div key="claim" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <MagneticButton
              onClick={claim}
              disabled={claiming}
              className="px-8 py-4 rounded-xl font-bold text-lg text-[#08080B] disabled:opacity-60"
              style={{ backgroundColor: DECK.green }}
            >
              {claiming ? "Adding to your collection…" : "Add him to my collection"}
            </MagneticButton>
          </motion.div>
        )}

        {phase === "claimed" && (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <p className="text-lg font-semibold" style={{ color: DECK.green }}>
              He's yours.
            </p>
            <button
              onClick={() => navigate("/profile")}
              className="text-sm text-white/50 underline underline-offset-4 hover:text-white transition-colors"
            >
              See him in your collection
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {error && <p className="mt-4 text-sm" style={{ color: DECK.red }}>{error}</p>}
    </div>
  );
};

export default FreeChameleonGift;
