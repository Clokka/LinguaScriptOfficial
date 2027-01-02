import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Row { email: string | null; display_name: string | null; days: number; can_email: boolean; source: string | null; created_at: string; ends_at: string | null; green_words: number }
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "no end");

/** Everyone who joined on /try. "Yes" = they said we may email them to ask what they think. */
export function Testers() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => { void (supabase as any).rpc("admin_testers").then(({ data, error }: any) => { setBad(!!error); setRows(data ?? []); }); }, []);
  if (!rows) return <p className="text-muted-foreground">Loading…</p>;
  if (bad) return <p className="text-muted-foreground">The list didn’t load. Please try again.</p>;
  return (
    <div className="space-y-3">
      <p>{rows.length} testers. Share <b>linguascript.co.uk/try</b></p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr>{["Who", "Joined", "Pro ends", "May email", "Green words", "From"].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-border">
          <td className="p-2">{r.display_name}<br />{r.email}</td><td className="p-2">{day(r.created_at)}</td><td className="p-2">{day(r.ends_at)}</td>
          <td className="p-2">{r.can_email ? "Yes" : "No"}</td><td className="p-2">{r.green_words}</td><td className="p-2">{r.source}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}
