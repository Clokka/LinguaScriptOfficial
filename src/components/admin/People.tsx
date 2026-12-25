// Admin → People: who signed up, their languages and how far they got; plus the email list.
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getLanguageLabel } from "@/lib/languages";
import { fetchPeople, STAGES, stageOf, type Person, type Stage } from "@/lib/adminPeople";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/premium";
import { Card, day, isMissing, LoadError, Pill, SetupStep, SubTabs } from "./kit";

const lang = (code: string | null) => (code ? getLanguageLabel(code) : "Not picked");
const level = (l: string | null) => (!l ? "" : /^(a1|beginner|below)$/i.test(l) ? "Beginner" : l.toUpperCase());

export default function People() {
  const [view, setView] = useState<"people" | "emails">("people");
  return (
    <div className="space-y-3">
      <SubTabs<"people" | "emails"> value={view} onChange={setView} items={[["people", "Learners"], ["emails", "Email list"]]} />
      {view === "people" ? <Learners /> : <Emails />}
    </div>
  );
}

function Learners() {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [problem, setProblem] = useState<"setup" | "error" | null>(null);
  const [stage, setStage] = useState<Stage | "All">("All");
  const [q, setQ] = useState("");
  const load = useCallback(async () => {
    setPeople(null); setProblem(null);
    const { people, error } = await fetchPeople();
    if (error) setProblem(isMissing(error) ? "setup" : "error");
    setPeople(people);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (people ?? []).filter((p) => (stage === "All" || stageOf(p) === stage)
      && (!s || `${p.email} ${lang(p.learning_language)} ${lang(p.native_language)}`.toLowerCase().includes(s)));
  }, [people, stage, q]);

  if (problem === "setup") return <SetupStep what="The people list" />;
  if (problem === "error") return <LoadError onRetry={load} />;
  if (!people) return <Skeleton className="h-64" />;
  const count = (s: Stage) => people.filter((p) => stageOf(p) === s).length;
  return (
    <>
      <SubTabs<Stage | "All"> value={stage} onChange={setStage}
        items={[["All", `All ${people.length}`] as const, ...STAGES.map((s) => [s, `${s} ${count(s)}`] as const)]} />
      <Card>
        <Input aria-label="Search people" placeholder="Search by email or language" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
        {shown.length === 0 ? <p className="text-sm text-muted-foreground">No one here yet.</p> : (
          <div className="relative overflow-x-auto">
            <table className="admin-table">
              <thead><tr><th>Email</th><th>Speaks</th><th>Learning</th><th>Level</th><th>Where they are</th><th>Joined</th></tr></thead>
              <tbody>{shown.map((p) => (
                <tr key={p.user_id}>
                  <td className="font-semibold">{p.email ?? "No email"}</td><td>{lang(p.native_language)}</td><td>{lang(p.learning_language)}</td>
                  <td>{level(p.cef_level)}</td><td><Pill on={stageOf(p) !== "Stuck in setup"}>{stageOf(p)}</Pill></td><td className="whitespace-nowrap">{day(p.created_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {people.length === 200 && <p className="mt-2 text-xs text-muted-foreground">Showing the newest 200 people.</p>}
      </Card>
    </>
  );
}

function Emails() {
  const [rows, setRows] = useState<{ id: string; email: string; created_at: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setRows(null); setFailed(false);
    const { data, error } = await supabase.from("email_signups").select("id, email, created_at").order("created_at", { ascending: false });
    if (error) setFailed(true);
    setRows(data ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (failed) return <LoadError onRetry={load} />;
  if (!rows) return <Skeleton className="h-40" />;
  const copy = async () => {
    try { await navigator.clipboard.writeText(rows.map((r) => r.email).join("\n")); toast.success("Emails copied"); }
    catch { toast.error("Your browser blocked copying."); }
  };
  return (
    <Card title={`${rows.length} people on the email list`} right={rows.length > 0 && <Button size="sm" variant="outline" onClick={copy}>Copy all</Button>}>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No one yet.</p> : (
        <table className="admin-table"><thead><tr><th>Email</th><th>Joined</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id}><td className="break-all">{r.email}</td><td>{day(r.created_at)}</td></tr>)}</tbody></table>
      )}
    </Card>
  );
}
