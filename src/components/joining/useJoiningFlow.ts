// Which joining flow does this person get? Controlled from PostHog, no code change needed:
// the feature flag "joining-flow" with the values old, goal, try or swipe.
//   - ?flow=goal (or try, swipe, old) always wins, for looking at one yourself. It isn't counted.
//   - No flag, no cookie consent, or PostHog too slow: the usual onboarding.
//   - Once shown, a person keeps the same flow on this device.
import { useEffect, useState } from "react";
import { posthogStarted, withPosthog } from "@/lib/posthog";
import type { FlowId } from "./flows";

export type Shown = FlowId | "old";
const FLAG = "joining-flow", KEY = "ls.joiningFlow", WAIT = 1500;
const isShown = (v: unknown): v is Shown => v === "old" || v === "goal" || v === "try" || v === "swipe";

export const previewFlow = (): Shown | null => {
  const v = new URLSearchParams(window.location.search).get("flow");
  return isShown(v) ? v : null;
};
const kept = (): Shown | null => { try { const v = localStorage.getItem(KEY); return isShown(v) ? v : null; } catch { return null; } };
const inEnglish = () => (navigator.language || "en").toLowerCase().startsWith("en");

/** null while deciding (a moment at most). */
export function useJoiningFlow(): Shown | null {
  // The new flows explain everything in English, so everyone else keeps the translated onboarding.
  const [flow, setFlow] = useState<Shown | null>(() => previewFlow() ?? kept() ?? (posthogStarted() && inEnglish() ? null : "old"));
  useEffect(() => {
    if (flow) return;
    let open = true;
    const settle = (v: Shown, remember: boolean) => {
      if (!open) return;
      open = false;
      if (remember) try { localStorage.setItem(KEY, v); } catch { /* private window */ }
      setFlow(v);
    };
    withPosthog((p) => p.onFeatureFlags(() => {
      if (!open) return; // too late: they already see something, so don't count them
      const v = p.getFeatureFlag(FLAG); // also tells PostHog that this person is in the test
      settle(isShown(v) ? v : "old", isShown(v));
    }));
    const t = window.setTimeout(() => settle("old", false), WAIT);
    return () => { open = false; window.clearTimeout(t); };
  }, [flow]);
  return flow;
}
