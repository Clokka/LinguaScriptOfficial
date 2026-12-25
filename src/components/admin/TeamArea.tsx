// Admin → Team: one-minute check-ins, meeting links, what each job can open, and logins.
import { lazy, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ADMIN_AREAS } from "@/lib/adminAreas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/premium";
import { Card, day, isMissing, LoadError, Out, SetupStep, SubTabs } from "./kit";

const TeamLogins = lazy(() => import("./TeamLogins"));
interface CheckIn { id: string; author: string; done: string; next: string; stuck: string; created_at: string }
const db = supabase as any;
const MEETING = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("LinguaScript team meeting")
  + "&details=" + encodeURIComponent("1. What did we finish?\n2. What is next?\n3. Is anyone stuck?");
const JOBS = [["admin", "Admin"], ["marketer", "Marketing or CRO"], ["engineer", "Engineer"]] as const;

export default function TeamArea({ isAdmin }: { isAdmin: boolean }) {
  const [view, setView] = useState<"checkins" | "logins">("checkins");
  return (
    <div className="space-y-3">
      <Card title="Meet and plan">
        <div className="flex flex-wrap gap-2">
          <Out href={MEETING}>Plan a meeting</Out><Out href="https://discord.com/app">Discord</Out>
          <Out href="https://app.asana.com">Asana</Out><Out href="https://miro.com/app/dashboard/">Miro</Out>
        </div>
      </Card>
      {isAdmin && <SubTabs<"checkins" | "logins"> value={view} onChange={setView} items={[["checkins", "Check-ins"], ["logins", "Logins"]]} />}
      {view === "logins" && isAdmin ? <><Jobs /><TeamLogins /></> : <CheckIns />}
    </div>
  );
}

const Jobs = () => (
  <Card title="What each job can open">
    <ul className="space-y-1 text-sm">{JOBS.map(([role, name]) => (
      <li key={role}><b>{name}:</b> {role === "admin" ? "everything" : ADMIN_AREAS.filter((a) => (a.roles as readonly string[]).includes(role)).map((a) => a.label).join(", ")}</li>
    ))}</ul>
  </Card>
);

function CheckIns() {
  const [rows, setRows] = useState<CheckIn[] | null>(null);
  const [problem, setProblem] = useState<"setup" | "error" | null>(null);
  const [f, setF] = useState({ done: "", next: "", stuck: "" });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setProblem(null);
    const { data, error } = await db.from("team_checkins").select("id, author, done, next, stuck, created_at").order("created_at", { ascending: false }).limit(30);
    if (error) setProblem(isMissing(error) ? "setup" : "error");
    setRows(data ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { error } = await db.from("team_checkins").insert({ done: f.done.trim(), next: f.next.trim(), stuck: f.stuck.trim() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setF({ done: "", next: "", stuck: "" }); toast.success("Checked in"); void load();
  };
  if (problem === "setup") return <SetupStep what="Check-ins" />;
  if (problem === "error") return <LoadError onRetry={load} />;
  if (!rows) return <Skeleton className="h-48" />;
  const field = (k: "done" | "next" | "stuck", label: string, required = false) => (
    <label className="text-sm font-semibold">{label}<Input className="mt-1" maxLength={500} required={required} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <>
      <Card title="Check in (takes 1 minute)">
        <form onSubmit={send} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          {field("done", "What did you finish?", true)}{field("next", "What is next?", true)}{field("stuck", "Are you stuck? (optional)")}
          <Button type="submit" disabled={busy}>Send</Button>
        </form>
      </Card>
      <Card title="Latest check-ins">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">No check-ins yet. Be the first.</p> : (
          <ul className="divide-y divide-border">{rows.map((r) => (
            <li key={r.id} className="py-2 text-sm"><b>{r.author}</b> <span className="text-muted-foreground">{day(r.created_at)}</span>
              <p>Done: {r.done}</p><p>Next: {r.next}</p>{r.stuck && <p className="font-semibold">Stuck: {r.stuck}</p>}</li>
          ))}</ul>
        )}
      </Card>
    </>
  );
}
