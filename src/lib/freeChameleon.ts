import { supabase } from "@/integrations/supabase/client";

/**
 * The free chameleon gift (/gift with no token, and /thechameleonmethod).
 *
 * "Keep my chameleon" is remembered on the device before sign-in, because new
 * learners don't come straight back: they go through onboarding or an email
 * link first. PetProvider finishes the claim as soon as they are signed in.
 */
const PENDING_KEY = "ls.pendingFreeChameleon";

export function rememberFreeChameleon() {
  try { localStorage.setItem(PENDING_KEY, "1"); } catch { /* private mode: ?claim= still works */ }
}

export function hasPendingFreeChameleon(): boolean {
  try { return localStorage.getItem(PENDING_KEY) === "1"; } catch { return false; }
}

let inFlight: Promise<{ error: string | null }> | null = null;

/** Safe to call twice: claim_free_pet gives one chameleon per account. */
export function claimFreeChameleon(): Promise<{ error: string | null }> {
  inFlight ??= (async () => {
    try {
      const { data, error } = await supabase.rpc("claim_free_pet", { p_pet_id: "chameleon" });
      const result = data as { ok?: boolean; error?: string } | null;
      if (error || !result?.ok) return { error: result?.error ?? error?.message ?? "Something went wrong." };
      try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
      return { error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Something went wrong." };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}
