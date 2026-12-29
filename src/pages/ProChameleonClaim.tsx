import { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, AlertCircle, Crown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { GiftUnboxScene, type GiftUnboxHandle } from "@/components/pets/GiftUnboxScene";
import { MagneticButton } from "@/components/landing/MagneticButton";
import { DECK } from "@/lib/deck-colors";
import { proGiftName } from "@/lib/proLength";
import { getPetById } from "@/lib/pets";
import { useCookieGap } from "@/components/gift/useCookieGap";
import { usePet } from "@/contexts/PetContext";

/**
 * Pro + pet giveaway: the animal and extras come from the link (separate from the one-time chameleon gift).
 *
 * A single reusable link: unlimited people can claim it. The present opens for
 * everyone; keeping the pet + Pro requires an account. Claims are
 * recorded in pro_chameleon_claims so admins can see every redeemer.
 */
type RpcFn = (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

type Phase = "loading" | "invalid" | "closed" | "opening" | "opened" | "claiming" | "claimed";

const ERROR_COPY: Record<string, string> = {
  not_found: "This giveaway link doesn't exist.",
  inactive: "This giveaway has ended.",
  already_claimed: "You've already used this gift, and its Pro time has run out.",
  not_signed_in: "Please create an account to claim your gift.",
};

export default function ProChameleonClaim() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { addToCollection, setActivePet } = usePet();
  const token = params.get("token") ?? "";

  const sceneRef = useRef<GiftUnboxHandle>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [label, setLabel] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [petId, setPetId] = useState("chameleon");
  const [days, setDays] = useState<number | null>(null);
  const [keptPro, setKeptPro] = useState(false);
  const [extras, setExtras] = useState<string[]>([]);
  const cookieGap = useCookieGap(); // room for the cookie box, so it never covers the button
  const [sceneReady, setSceneReady] = useState(false);
  const pet = getPetById(petId) ?? getPetById("chameleon")!;
  const name = pet.name.toLowerCase();

  const returnTo = `/pro-chameleon?token=${token}&claim=1`;

  useEffect(() => {
    if (!token) {
      setPhase("invalid");
      setError("No giveaway token provided.");
      return;
    }
    (async () => {
      const { data, error: rpcError } = await (supabase.rpc as unknown as RpcFn)(
        "preview_pro_chameleon_link",
        { _token: token },
      );
      const row = data as { ok?: boolean; error?: string; label?: string | null; pet_id?: string; accessories?: string[] | null; days?: number | null } | null;
      if (rpcError || !row?.ok) {
        setPhase("invalid");
        setError(ERROR_COPY[row?.error ?? ""] ?? rpcError?.message ?? "Something went wrong.");
        return;
      }
      setLabel(row.label ?? null);
      setPetId(row.pet_id ?? "chameleon");
      setExtras(row.accessories ?? []);
      setDays(row.days ?? null);
      setPhase("closed");
    })();
  }, [token]);

  const claim = async () => {
    setPhase("claiming");
    setError("");
    const { data, error: rpcError } = await (supabase.rpc as unknown as RpcFn)(
      "claim_pro_chameleon_link",
      { _token: token },
    );
    const result = data as { ok?: boolean; error?: string; kept_longer_pro?: boolean } | null;
    if (rpcError || !result?.ok) {
      setPhase("opened");
      setError(ERROR_COPY[result?.error ?? ""] ?? rpcError?.message ?? "Couldn't claim this gift.");
      return;
    }
    setKeptPro(!!result.kept_longer_pro);
    setPhase("claimed");
    void addToCollection(pet.id);
    void setActivePet(pet.id); // the pet they just unwrapped is the one that keeps them company
    try {
      const confetti = (await import("canvas-confetti")).default;
      confetti({ particleCount: 160, spread: 90, origin: { y: 0.5 } });
      window.setTimeout(() => confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } }), 350);
    } catch {
      /* decorative */
    }
  };

  // Returning from auth with ?claim=1 — finish the claim automatically.
  useEffect(() => {
    if (authLoading || !user || !token) return;
    if (params.get("claim") !== "1") return;
    if (phase === "loading" || phase === "invalid") return;
    void claim().then(() => {
      params.delete("claim");
      setParams(params, { replace: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, token, phase === "loading"]);

  // Claimed straight after sign-in: open the box, so the pet is there and not a shut present.
  useEffect(() => {
    if (phase === "claimed" && sceneReady) sceneRef.current?.open();
  }, [phase, sceneReady]);

  const open = () => {
    if (phase !== "closed" || !sceneReady) return; // opening before the pet has loaded shows an empty box
    setPhase("opening");
    sceneRef.current?.open?.();
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-6" style={{ paddingBottom: 24 + cookieGap }}>
      <div className="absolute inset-0 bg-gradient-hero pointer-events-none" />

      <div className="relative z-10 w-full max-w-md text-center">
        {phase === "loading" && (
          <div className="flex flex-col items-center gap-3 py-16">
            <Loader2 className="w-9 h-9 animate-spin text-primary" />
            <p className="text-muted-foreground">Checking your gift…</p>
          </div>
        )}

        {phase === "invalid" && (
          <div className="glass-panel-strong p-8 flex flex-col items-center gap-3">
            <AlertCircle className="w-10 h-10 text-destructive" />
            <p className="text-foreground">{error}</p>
            <MagneticButton
              onClick={() => navigate("/discover")}
              className="px-6 py-3 rounded-xl font-semibold text-[#08080B]"
              style={{ backgroundColor: DECK.green }}
            >
              Back to LinguaScript
            </MagneticButton>
          </div>
        )}

        {phase !== "loading" && phase !== "invalid" && (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-muted-foreground mb-4">
              {label ?? "A gift for you"}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.1] mb-4 text-foreground">
              The {name} + {proGiftName(days)}.
              <br />
              <span style={{ color: DECK.green }}>Both free.</span>
            </h1>

            <div
              className="mx-auto mb-6 flex items-center justify-center"
              role="button"
              tabIndex={0}
              onClick={open}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open()}
              style={{ cursor: phase === "closed" ? "pointer" : "default", width: 300, height: 300 }}
            >
              <GiftUnboxScene
                ref={sceneRef}
                petGlb={pet.glbFile}
                accessories={extras.filter((e) => e !== "flowers")}
                showFlowers={extras.includes("flowers")}
                calm
                petYaw={0.5}
                flatPet={`/pets/thumbs/${pet.id}.webp`}
                size={300}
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
                    {sceneReady ? "Open your gift" : "One second…"}
                  </MagneticButton>
                </motion.div>
              )}

              {(phase === "opened" || phase === "claiming") && (
                <motion.div
                  key="claim"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-3"
                >
                  <p className="text-muted-foreground">
                    Get Pro <span className="text-foreground font-semibold">and</span> the {name} for free.
                  </p>
                  <MagneticButton
                    onClick={() =>
                      user
                        ? claim()
                        : navigate(`/auth?next=${encodeURIComponent(returnTo)}`)
                    }
                    disabled={phase === "claiming"}
                    className="px-8 py-4 rounded-xl font-bold text-lg text-[#08080B] disabled:opacity-60 inline-flex items-center gap-2"
                    style={{ backgroundColor: DECK.green }}
                  >
                    <Crown className="w-5 h-5" />
                    {phase === "claiming"
                      ? "Unlocking…"
                      : user
                        ? `Claim Pro + my ${name}`
                        : "Create a free account to claim"}
                  </MagneticButton>
                  <p className="text-xs text-muted-foreground">
                    {days === null ? "Lifetime Pro" : `${proGiftName(days)}, starting when you claim`} · No card required
                  </p>
                </motion.div>
              )}

              {phase === "claimed" && (
                <motion.div
                  key="done"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-3"
                >
                  <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-400">
                    <Crown className="w-3.5 h-3.5" /> Pro member
                  </div>
                  <p className="text-lg font-semibold" style={{ color: DECK.green }}>
                    {keptPro ? `The ${name} is yours. Your own Pro lasts longer, so you keep it.`
                      : `The ${name} is yours, with ${proGiftName(days)}.`}
                  </p>
                  <MagneticButton
                    onClick={() => navigate("/discover")}
                    className="px-8 py-4 rounded-xl font-bold text-lg text-[#08080B]"
                    style={{ backgroundColor: DECK.green }}
                  >
                    Start learning
                  </MagneticButton>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <p className="mt-4 text-sm" style={{ color: DECK.red }}>
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
