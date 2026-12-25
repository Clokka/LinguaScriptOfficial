// Who has a team login and what each job can open. Used by /admin → Team and HQ → Team.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassCard, Eyebrow, Skeleton } from "@/components/premium";

export default function TeamLogins() {
  const [rows, setRows] = useState<{ email: string; roles: string[] }[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("marketer");
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const { data, error } = await (supabase as any).rpc("admin_team_members");
    if (error) { toast.error(error.message); setRows([]); return; }
    setRows(data ?? []);
  };
  useEffect(() => { void load(); }, []);
  const set = async (grant: boolean, who = email, r = role) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc("admin_set_team_role", { _email: who.trim(), _role: r, _grant: grant });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(grant ? "Login given" : "Login removed");
    setEmail(""); void load();
  };
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_320px]">
      <GlassCard className="p-4">
        {rows === null ? <Skeleton className="h-32" /> : rows.length === 0 ? <p className="text-sm text-muted-foreground">No team yet.</p> : (
          <table className="w-full text-sm">
            <thead><tr><th className="pb-2 text-left font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Email</th><th className="pb-2 text-left font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Roles</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.email} className="border-t border-white/5">
                <td className="py-2">{r.email}</td>
                <td className="py-2 space-x-1">{r.roles.map((x) => (
                  <span key={x} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-xs">{x}
                    {x !== "admin" && <button aria-label={`Remove ${x}`} disabled={busy} onClick={() => { if (confirm(`Remove ${x} from ${r.email}?`)) void set(false, r.email, x); }}>✕</button>}
                  </span>
                ))}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </GlassCard>
      <GlassCard className="p-4 space-y-2">
        <Eyebrow>Give a login</Eyebrow>
        <p className="text-xs text-muted-foreground">They sign up on linguascript.co.uk first, then you add them here.</p>
        <Input placeholder="Their account email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className="w-full rounded-md border border-white/10 bg-background px-2 py-2 text-sm" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
          <option value="marketer">Marketing or CRO: UGC, tracking, partners. No customer emails</option>
          <option value="engineer">Engineer: UGC and tracking. No customer emails</option>
          <option value="partner">Partner: only their own numbers</option>
        </select>
        <Button className="w-full" disabled={busy || !email} onClick={() => set(true)}>Give login</Button>
      </GlassCard>
    </div>
  );
}
