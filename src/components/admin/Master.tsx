// /admin/admin — the master login's page: add people and tick what each one sees.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { JOBS, SHARED_AREAS } from "@/lib/adminAreas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/premium";
import { Card, isMissing, LoadError, Pill, SetupStep } from "./kit";

interface Member { user_id: string; email: string; job: string; areas: string[]; master: boolean }
const rpc = (name: string, args?: Record<string, unknown>) => (supabase as any).rpc(name, args);

export default function Master({ onPreview }: { onPreview: (who: string, areas: string[]) => void }) {
  const [team, setTeam] = useState<Member[] | null>(null);
  const [problem, setProblem] = useState<"setup" | "error" | null>(null);
  const [email, setEmail] = useState("");
  const [job, setJob] = useState(JOBS[0].name);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setProblem(null);
    const { data, error } = await rpc("master_team");
    if (error) setProblem(isMissing(error) ? "setup" : "error");
    setTeam(data ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (who: string, jobName: string, areas: string[]) => {
    setBusy(true);
    const { error } = await rpc("master_set_access", { _email: who, _job: jobName, _areas: areas });
    setBusy(false);
    if (error) { toast.error(error.message); return false; }
    await load();
    return true;
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const who = email.trim().toLowerCase();
    if (team?.some((m) => m.email.toLowerCase() === who)) { toast.error("They're already on the team. Change their ticks below."); return; }
    if (await save(who, job, JOBS.find((j) => j.name === job)?.areas ?? [])) { setEmail(""); toast.success("Added. Check their ticks below."); }
  };
  const remove = async (m: Member) => {
    if (!window.confirm(`Take ${m.email} off the team? They keep their normal LinguaScript account.`)) return;
    setBusy(true);
    const { error } = await rpc("master_remove", { _user_id: m.user_id });
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success("Removed from the team"); void load(); }
  };

  if (problem === "setup") return <SetupStep what="Choosing what your team sees" />;
  if (problem === "error") return <LoadError onRetry={load} />;
  if (!team) return <Skeleton className="h-64" />;
  const members = team.filter((m) => !m.master);
  return (
    <div className="space-y-3">
      <Card title="Add someone">
        <form onSubmit={add} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_200px_auto]">
          <Input type="email" required aria-label="Their email" placeholder="Their LinguaScript email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select aria-label="Their job" className="admin-select" value={job} onChange={(e) => setJob(e.target.value)}>{JOBS.map((j) => <option key={j.name}>{j.name}</option>)}</select>
          <Button type="submit" disabled={busy}>Add</Button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">They need a normal LinguaScript account first. The job sets the starting ticks, and you can change them.</p>
      </Card>

      {members.length === 0 && <Card><p className="text-sm text-muted-foreground">No one on the team yet. Add the first person above.</p></Card>}
      {members.map((m) => (
        <Card key={m.user_id}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <b className="break-all">{m.email}</b>
            <select aria-label={`Job for ${m.email}`} className="admin-select" disabled={busy} value={m.job}
              onChange={(e) => void save(m.email, e.target.value, JOBS.find((j) => j.name === e.target.value)?.areas ?? m.areas)}>
              {!JOBS.some((j) => j.name === m.job) && <option>{m.job}</option>}{JOBS.map((j) => <option key={j.name}>{j.name}</option>)}
            </select>
            <span className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" onClick={() => onPreview(m.email, m.areas)}>See what they see</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(m)}>Remove</Button>
            </span>
          </div>
          <fieldset disabled={busy} className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            <legend className="sr-only">What {m.email} can see</legend>
            {SHARED_AREAS.map((a) => {
              const on = m.areas.includes(a.id);
              return (
                <label key={a.id} className="admin-row flex min-h-11 cursor-pointer items-start gap-2.5 p-2.5">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#1e7f3e]" checked={on}
                    onChange={() => void save(m.email, m.job, on ? m.areas.filter((x) => x !== a.id) : [...m.areas, a.id])} />
                  <span><b className="block text-sm">{a.label}</b><span className="text-xs text-muted-foreground">{a.gives}</span></span>
                </label>
              );
            })}
          </fieldset>
        </Card>
      ))}

      <Card title="Master logins">
        <ul className="space-y-1 text-sm">{team.filter((m) => m.master).map((m) => <li key={m.user_id} className="flex items-center gap-2"><span className="break-all">{m.email}</span><Pill on>Sees everything</Pill></li>)}</ul>
        <p className="mt-2 text-xs text-muted-foreground">Only master logins can open this page, Payments, or change what people see. If someone here shouldn't be, their admin role must be removed in Supabase.</p>
      </Card>
    </div>
  );
}
