// Admin → Home: a short "what needs you" list and the buttons used most. Deep numbers are in PostHog.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { type AdminArea } from "@/lib/adminAreas";
import { fetchPeople, stageOf } from "@/lib/adminPeople";
import { Button } from "@/components/ui/button";
import { Card } from "./kit";

type Counts = Partial<Record<"people" | "stuck" | "words" | "pro" | "videos" | "schools", number>>;
const db = supabase as any;

export default function HomeArea({ open, go }: { open: AdminArea[]; go: (a: AdminArea) => void }) {
  const can = (a: AdminArea) => open.includes(a);
  const seesPeople = open.includes("people");
  const seesUgc = open.includes("ugc");
  const seesPartners = open.includes("partners");
  const [n, setN] = useState<Counts>({});
  useEffect(() => {
    let alive = true;
    const add = (c: Counts) => alive && setN((v) => ({ ...v, ...c }));
    if (seesPeople) void fetchPeople().then(({ people, error }) => {
      if (error) return;
      const at = (s: string) => people.filter((p) => stageOf(p) === s).length;
      add({ people: people.length, stuck: at("Stuck in setup"), words: people.filter((p) => p.words > 0).length, pro: at("Pro") });
    });
    if (seesUgc) db.from("ugc_items").select("id", { count: "exact", head: true }).eq("status", "To check").then((r: any) => { if (!r.error) add({ videos: r.count ?? 0 }); });
    if (seesPartners) db.from("school_enquiries").select("id", { count: "exact", head: true }).eq("status", "new").then((r: any) => { if (!r.error) add({ schools: r.count ?? 0 }); });
    return () => { alive = false; };
  }, [seesPeople, seesUgc, seesPartners]);

  const show = (v?: number) => (v === undefined ? "–" : v === 200 ? "200+" : v);
  const todo = ([["stuck", "stuck in setup", "people"], ["videos", "UGC to check", "ugc"], ["schools", "waiting in Schools", "partners"]] as const)
    .filter(([k, , a]) => (n[k] ?? 0) > 0 && can(a));
  const quick = ([["campaigns", "Make a gift link"], ["payments", "Make a payment link"], ["ugc", "Add a creator video"], ["videos", "Add a film"], ["website", "Change the homepage"], ["tracking", "Open tracking"], ["team", "Check in"]] as const).filter(([a]) => can(a));
  return (
    <div className="space-y-3">
      {seesPeople && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([["people", "learners"], ["stuck", "stuck in setup"], ["words", "saved a word"], ["pro", "with Pro"]] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => go("people")} className="admin-card p-3 text-left hover:border-primary">
              <span className="block text-2xl font-extrabold">{show(n[k])}</span><span className="text-sm text-muted-foreground">{label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="Needs you">
          {todo.length === 0 ? <p className="text-sm text-muted-foreground">Nothing waiting right now.</p> : (
            <ul className="divide-y divide-border">{todo.map(([k, label, a]) => (
              <li key={k} className="flex items-center justify-between gap-2 py-2 text-sm"><span><b>{n[k]}</b> {label}</span><Button size="sm" variant="outline" onClick={() => go(a)}>Open</Button></li>
            ))}</ul>
          )}
        </Card>
        <Card title="Quick buttons">
          <div className="grid grid-cols-2 gap-2">{quick.map(([a, label]) => <Button key={a} className="h-auto min-h-11 whitespace-normal" onClick={() => go(a)}>{label}</Button>)}</div>
        </Card>
      </div>
    </div>
  );
}
