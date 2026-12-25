import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const WAIT_MS = 12_000;

/**
 * The signed-in person's team roles. `status` never sticks on "loading": a slow
 * or failed check becomes "error", so the page can offer "Try again".
 */
export function useTeamRoles() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [result, setResult] = useState<{ for: string; roles: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    if (!loading && !userId) return;
    const timer = setTimeout(() => alive && setFailed(true), WAIT_MS);
    if (userId) {
      supabase.from("user_roles").select("role").eq("user_id", userId).then(({ data, error }) => {
        if (!alive) return;
        clearTimeout(timer);
        if (error) { setFailed(true); return; }
        setFailed(false);
        setResult({ for: userId, roles: (data ?? []).map((r) => String(r.role)) });
      });
    }
    return () => { alive = false; clearTimeout(timer); };
  }, [userId, loading, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  const roles = result && result.for === userId ? result.roles : [];
  const known = Boolean(result && result.for === userId);
  const status = known ? "ready" : failed ? "error" : loading || userId ? "loading" : "signed-out";
  return { status: status as "ready" | "error" | "loading" | "signed-out", user, roles, retry };
}
