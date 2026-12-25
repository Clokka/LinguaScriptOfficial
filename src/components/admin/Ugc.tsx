// Admin → UGC: creator videos from first idea to posted (table ugc_items).
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/premium";
import { Card, day, isMissing, LoadError, SetupStep, SubTabs } from "./kit";

const STATUSES = ["Brief", "Filming", "To check", "Approved", "Posted"] as const;
type Status = (typeof STATUSES)[number];
interface Item { id: string; creator: string; title: string; platform: string; link: string | null; status: Status; created_at: string }
const db = supabase as any;
const EMPTY = { creator: "", title: "", platform: "TikTok", link: "" };

export default function Ugc() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [problem, setProblem] = useState<"setup" | "error" | null>(null);
  const [show, setShow] = useState<Status | "All">("All");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setProblem(null);
    const { data, error } = await db.from("ugc_items").select("id, creator, title, platform, link, status, created_at").order("created_at", { ascending: false }).limit(300);
    if (error) setProblem(isMissing(error) ? "setup" : "error");
    setItems(data ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const link = form.link.trim();
    if (link && !/^https?:\/\//i.test(link)) { toast.error("The link must start with https://"); return; }
    setBusy(true);
    const { error } = await db.from("ugc_items").insert({ creator: form.creator.trim(), title: form.title.trim(), platform: form.platform, link: link || null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setForm(EMPTY); toast.success("Video added"); void load();
  };
  const change = async (id: string, status: Status) => {
    const { error } = await db.from("ugc_items").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else setItems((v) => (v ?? []).map((i) => (i.id === id ? { ...i, status } : i)));
  };
  const remove = async (i: Item) => {
    if (!window.confirm(`Delete "${i.title}"?`)) return;
    const { error } = await db.from("ugc_items").delete().eq("id", i.id);
    if (error) toast.error(error.message); else setItems((v) => (v ?? []).filter((x) => x.id !== i.id));
  };

  if (problem === "setup") return <SetupStep what="The UGC list" />;
  if (problem === "error") return <LoadError onRetry={load} />;
  if (!items) return <Skeleton className="h-64" />;
  const shown = items.filter((i) => show === "All" || i.status === show);
  return (
    <div className="space-y-3">
      <Card title="Add a video">
        <form onSubmit={add} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_130px_1.4fr_auto]">
          <Input required maxLength={80} aria-label="Creator" placeholder="Creator" value={form.creator} onChange={(e) => setForm({ ...form, creator: e.target.value })} />
          <Input required maxLength={160} aria-label="Video idea" placeholder="Video idea" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select aria-label="Where" className="admin-select" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
            {["TikTok", "Instagram", "YouTube", "Other"].map((p) => <option key={p}>{p}</option>)}
          </select>
          <Input aria-label="Link" placeholder="Link (optional)" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
          <Button type="submit" disabled={busy}>Add</Button>
        </form>
      </Card>
      <SubTabs<Status | "All"> value={show} onChange={setShow}
        items={[["All", `All ${items.length}`] as const, ...STATUSES.map((s) => [s, `${s} ${items.filter((i) => i.status === s).length}`] as const)]} />
      <Card>
        {shown.length === 0 ? <p className="text-sm text-muted-foreground">No videos here yet.</p> : (
          <div className="relative overflow-x-auto"><table className="admin-table">
            <thead><tr><th>Video</th><th>Creator</th><th>Where</th><th>Step</th><th>Added</th><th><span className="sr-only">Delete</span></th></tr></thead>
            <tbody>{shown.map((i) => (
              <tr key={i.id}>
                <td className="font-semibold">{i.link ? <a className="text-primary underline" href={i.link} target="_blank" rel="noreferrer">{i.title}</a> : i.title}</td>
                <td>{i.creator}</td><td>{i.platform}</td>
                <td><select aria-label={`Step for ${i.title}`} className="admin-select" value={i.status} onChange={(e) => void change(i.id, e.target.value as Status)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
                <td className="whitespace-nowrap">{day(i.created_at)}</td>
                <td><Button size="sm" variant="ghost" onClick={() => void remove(i)}>Delete</Button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
