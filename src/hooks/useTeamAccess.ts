import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const WAIT_MS = 12_000;
interface Access { for: string; member: boolean; master: boolean; areas: string[]; setup: boolean }

/**
 * What the signed-in person may open. `status` never sticks on "loading": a
 * slow or failed check becomes "error", so the page can offer "Try again".
 * Without docs/sql/admin-team.sql only the master gets in (`setup` is true).
 */
export function useTeamAccess() {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [result, setResult] = useState<Access | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    if (!loading && !userId) return;
    const timer = setTimeout(() => alive && setFailed(true), WAIT_MS);
    if (userId) {
      Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", userId),
        (supabase as any).rpc("my_team_access"),
      ]).then(([roles, mine]) => {
        if (!alive) return;
        clearTimeout(timer);
        const setup = ["PGRST202", "42883"].includes(mine.error?.code);
        if (roles.error || (mine.error && !setup)) { setFailed(true); return; }
        const master = (roles.data ?? []).some((r) => r.role === "admin");
        const areas = mine.data as string[] | null; // null = not on the team
        setFailed(false);
        setResult({ for: userId, master, member: master || Array.isArray(areas), areas: areas ?? [], setup });
      }).catch(() => { if (alive) { clearTimeout(timer); setFailed(true); } });
    }
    return () => { alive = false; clearTimeout(timer); };
  }, [userId, loading, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  const known = result && result.for === userId ? result : null;
  const status: "ready" | "error" | "loading" | "signed-out" =
    known ? "ready" : failed ? "error" : loading || userId ? "loading" : "signed-out";
  return { status, user, retry, member: !!known?.member, master: !!known?.master, areas: known?.areas ?? [], setup: !!known?.setup };
}
