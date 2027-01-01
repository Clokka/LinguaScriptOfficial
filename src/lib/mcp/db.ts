// The learner's own view of the database: every query runs as them, so the access rules apply.
import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";

const env = (key: string) => (globalThis as { Deno?: { env: { get: (k: string) => string | undefined } } }).Deno?.env.get(key) ?? (typeof process !== "undefined" ? process.env[key] : undefined);

/** Supabase gives its functions SUPABASE_ANON_KEY by itself; SUPABASE_PUBLISHABLE_KEY only exists if someone adds it. */
export function client(ctx: ToolContext) {
  const url = env("SUPABASE_URL"), key = env("SUPABASE_PUBLISHABLE_KEY") ?? env("SUPABASE_ANON_KEY");
  if (!url || !key) throw new Error("server settings missing");
  return createClient(url, key, { global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } }, auth: { persistSession: false, autoRefreshToken: false } });
}
