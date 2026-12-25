import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { GiftUnboxScene, type GiftUnboxHandle } from "@/components/pets/GiftUnboxScene";
import { claimFreeChameleon, rememberFreeChameleon } from "@/lib/freeChameleon";
import { usePet } from "@/contexts/PetContext";
import { useAuth } from "@/hooks/useAuth";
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
export const FreeChameleonGift = ({ returnTo = "/thechameleonmethod", festive = false }: { returnTo?: string; festive?: boolean }) => {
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

  // /gift, from Instagram: same colours as the story, one button, and everything
  // fits above the cookie box so the button is never hidden.
  if (festive) {
    const out = phase === "opened" || phase === "claimed";
    const button = {
      closed: { label: sceneReady ? "Open it" : "One second…", go: open, off: !sceneReady },
      opening: null,
      opened: user
        ? { label: claiming ? "One second…" : "Keep him", go: claim, off: claiming }
        : { label: "Keep him", go: keep, off: false },
      claimed: { label: "See him", go: () => navigate("/profile"), off: false },
    }[phase];
    const size = Math.max(170, Math.min(340, window.innerHeight - 405, window.innerWidth - 32));
    return (
      <div className="flex w-full max-w-md flex-col items-center text-center" style={{ fontFamily: "NunitoGift, Nunito, system-ui, sans-serif" }}>
        <style>{`@font-face{font-family:NunitoGift;src:url(/fonts/nunito-900.woff2) format("woff2");font-weight:800 900;font-display:swap}@font-face{font-family:NunitoGift;src:url(/fonts/nunito-700.woff2) format("woff2");font-weight:400 700;font-display:swap}`}</style>
        <h1 className="text-[2.6rem] font-black leading-[1.05] tracking-tight" aria-live="polite">
          {phase === "claimed" ? <>He’s yours!</> : out ? <>Meet your<br />chameleon</> : <>A present<br />for you</>}
        </h1>
        <div onClick={open} className="mt-1" style={{ cursor: phase === "closed" ? "pointer" : "default", width: size, height: size }}>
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
        <div className="flex h-[104px] w-full flex-col items-center">
          {button && (
            <button
              onClick={button.go}
              disabled={button.off}
              className="h-16 w-full max-w-xs rounded-full bg-white text-2xl font-black text-[#12261A] shadow-[0_6px_0_#12482F] transition-transform active:translate-y-1 active:shadow-none focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#FFD54A] disabled:opacity-70"
            >
              {button.label}
            </button>
          )}
          {phase === "opened" && !user && <p className="mt-3 text-base font-bold text-[#08080B]">Free account. No card.</p>}
        </div>
        {error && <p role="alert" className="mt-2 rounded-2xl bg-white px-4 py-2 text-base font-bold text-[#B3201A]">{error}</p>}
      </div>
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
