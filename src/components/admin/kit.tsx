// Small shared pieces for the admin: cards, pills, sub-tabs and the "one setup step" card.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export const Card = ({ title, right, children, className }: { title?: string; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn("admin-card p-4", className)}>
    {(title || right) && <div className="mb-2 flex items-center justify-between gap-2"><h2 className="font-bold">{title}</h2>{right}</div>}
    {children}
  </section>
);

export const Pill = ({ on, children }: { on?: boolean; children: ReactNode }) => (
  <span className={cn("inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold", on ? "bg-[#d9f5e1] text-[#0d5a28]" : "bg-muted text-muted-foreground")}>{children}</span>
);

export function SubTabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: readonly (readonly [T, string])[] }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1">
      {items.map(([id, label]) => (
        <button key={id} type="button" onClick={() => onChange(id)} aria-pressed={value === id}
          className={cn("min-h-11 whitespace-nowrap rounded-full border px-4 text-sm font-bold sm:min-h-9", value === id ? "border-transparent bg-[#d9f5e1] text-[#0d5a28]" : "border-border bg-card text-muted-foreground")}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Supabase's error when a table or function hasn't been created yet. */
export const isMissing = (e: { code?: string; message?: string } | null | undefined) =>
  Boolean(e && (["42P01", "42883", "PGRST202", "PGRST205"].includes(e.code ?? "") || /schema cache|does not exist/i.test(e.message ?? "")));

export const SetupStep = ({ what }: { what: string }) => (
  <Card title="One setup step left">
    <p className="text-sm text-muted-foreground">
      {what} needs a place in the database. Open Supabase, go to SQL Editor, paste the text from
      {" "}<a className="font-bold text-primary underline" target="_blank" rel="noreferrer" href="https://github.com/Clokka/LinguaScriptOfficial/blob/main/docs/sql/admin-team.sql">this file</a>{" "}
      and press Run. You only do this once.
    </p>
  </Card>
);

export const LoadError = ({ onRetry }: { onRetry: () => void }) => (
  <Card><p className="mb-3 text-sm">This didn't load. Check your internet and try again.</p><Button size="sm" onClick={onRetry}>Try again</Button></Card>
);

export const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <Button asChild variant="outline" size="sm"><a href={href} target="_blank" rel="noreferrer">{children}</a></Button>
);

export const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
