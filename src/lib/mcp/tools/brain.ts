// The learner's "brain": a few short lines any AI they connect can read, so they don't start from zero each time.
// Small on purpose (12 topics, 160 letters each; the database enforces it: docs/sql/words-and-brain.sql).
import { createClient } from "@supabase/supabase-js";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";

const db = (ctx: ToolContext) => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
  global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
  auth: { persistSession: false, autoRefreshToken: false },
});
const say = (text: string, isError = false) => ({ content: [{ type: "text" as const, text }], isError });
const topic = z.string().min(2).max(30).describe("One or two plain words, e.g. 'goal', 'interests', 'past tense'. The same topic replaces the old line.");

export const getBrain = defineTool({
  name: "get_brain", title: "What LinguaScript remembers",
  description: "Read the short notes saved about this learner (goal, interests, mistakes to work on). Call it first in a new chat.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    if (!ctx.isAuthenticated()) return say("Not authenticated", true);
    const { data, error } = await db(ctx).from("learner_notes").select("topic, note, updated_at").eq("user_id", ctx.getUserId()!).order("updated_at", { ascending: false });
    if (error) return say(error.message, true);
    return { ...say(data.length ? data.map((n) => `${n.topic}: ${n.note}`).join("\n") : "Nothing remembered yet."), structuredContent: { notes: data } };
  },
});
export const remember = defineTool({
  name: "remember", title: "Remember one thing",
  description: "Save one short line about the learner that will change how they're taught later. Only what they said themselves. Nothing sensitive (health, money, religion, passwords, other people). At most 12 topics.",
  inputSchema: { topic, note: z.string().min(3).max(160).describe("One short, plain line.") },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ topic: t, note }, ctx) => {
    if (!ctx.isAuthenticated()) return say("Not authenticated", true);
    const { error } = await db(ctx).from("learner_notes").upsert({ user_id: ctx.getUserId()!, topic: t.trim().toLowerCase(), note: note.trim(), updated_at: new Date().toISOString() }, { onConflict: "user_id,topic" });
    return error ? say(/12 topics/.test(error.message) ? "The brain is full (12 topics). Forget one first." : error.message, true) : say(`Remembered ${t}.`);
  },
});
export const forget = defineTool({
  name: "forget", title: "Forget one thing",
  description: "Delete one topic from the learner's notes.",
  inputSchema: { topic },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ topic: t }, ctx) => {
    if (!ctx.isAuthenticated()) return say("Not authenticated", true);
    const { error } = await db(ctx).from("learner_notes").delete().eq("user_id", ctx.getUserId()!).eq("topic", t.trim().toLowerCase());
    return error ? say(error.message, true) : say(`Forgot ${t}.`);
  },
});
