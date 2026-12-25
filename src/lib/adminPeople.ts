import { supabase } from "@/integrations/supabase/client";

export interface Person {
  user_id: string; email: string | null; created_at: string;
  native_language: string | null; learning_language: string | null; cef_level: string | null;
  onboarded: boolean; is_pro: boolean; words: number;
}

/** Newest 200 learners (admins only; needs docs/sql/admin-team.sql). */
export async function fetchPeople() {
  const { data, error } = await (supabase as any).rpc("admin_people", { _limit: 200 });
  return { people: (data as Person[] | null) ?? [], error: error as { code?: string; message: string } | null };
}

export const STAGES = ["Stuck in setup", "Finished setup", "Saving words", "Pro"] as const;
export type Stage = (typeof STAGES)[number];

export const stageOf = (p: Person): Stage =>
  p.is_pro ? "Pro" : p.words > 0 ? "Saving words" : p.onboarded ? "Finished setup" : "Stuck in setup";
