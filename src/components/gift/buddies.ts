import { supabase } from "@/integrations/supabase/client";

/** A buddy is a normal friend (friendships table); the invite is a present link. */
export const MAX_BUDDIES = 5;
const PENDING = "ls.pendingBuddy";
const SENT = "ls.buddyInvites";

// The friend functions are newer than the generated types.
const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;

export const buddyLink = (code: string) =>
  `${window.location.origin}/gift?buddy=${encodeURIComponent(code)}&utm_source=buddy&utm_medium=invite`;

/** Opened a friend's present: remember who sent it until there is an account. */
export function rememberBuddy(code: string | null) {
  if (!code || !/^[a-z0-9]{4,16}$/i.test(code)) return;
  try { localStorage.setItem(PENDING, code); } catch { /* private mode */ }
}
export function hasPendingBuddy(): boolean {
  try { return !!localStorage.getItem(PENDING); } catch { return false; }
}
/** Signed in now: send the friend request to whoever sent the present. */
export async function connectPendingBuddy(): Promise<void> {
  let code: string | null = null;
  try { code = localStorage.getItem(PENDING); } catch { return; }
  if (!code) return;
  const { error } = await rpc("add_friend_by_code", { _code: code });
  // A wrong code or your own link will never work, so don't try again for ever.
  if (!error || /unknown_code|cannot_friend_self/.test(error.message)) {
    try { localStorage.removeItem(PENDING); } catch { /* ignore */ }
  }
}

export async function loadBuddies(userId: string): Promise<{ code: string | null; joined: number }> {
  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from("profiles").select("friend_code").eq("user_id", userId).maybeSingle(),
    supabase.from("friendships").select("user_id", { count: "exact", head: true }).eq("friend_id", userId),
  ]);
  return { code: profile?.friend_code ?? null, joined: Math.min(MAX_BUDDIES, count ?? 0) };
}

export function invitesSent(): number {
  try { return Math.min(MAX_BUDDIES, Number(localStorage.getItem(SENT)) || 0); } catch { return 0; }
}
export function countInvite(): number {
  const n = Math.min(MAX_BUDDIES, invitesSent() + 1);
  try { localStorage.setItem(SENT, String(n)); } catch { /* ignore */ }
  return n;
}
