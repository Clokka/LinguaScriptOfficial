import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PRO_LENGTHS } from "@/lib/proLength";

const chip = (on: boolean) =>
  cn("min-h-11 rounded-lg border-2 px-3 text-sm font-semibold text-foreground", on ? "border-primary bg-primary/10" : "border-border bg-card");

/** Pick how long Pro lasts. null = lifetime; 0 = "Other" is open but no number typed yet. */
export function ProLength({ days, onChange }: { days: number | null; onChange: (days: number | null) => void }) {
  const [other, setOther] = useState(false);
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-foreground">How long does Pro last?</legend>
      <div className="flex flex-wrap gap-2">
        {PRO_LENGTHS.map((l) => (
          <button key={l.name} type="button" aria-pressed={!other && days === l.days} className={chip(!other && days === l.days)}
            onClick={() => { setOther(false); onChange(l.days); }}>{l.name}</button>
        ))}
        <button type="button" aria-pressed={other} className={chip(other)} onClick={() => { setOther(true); onChange(0); }}>Other</button>
        {other && (
          <Input autoFocus inputMode="numeric" aria-label="Number of days" placeholder="Days, e.g. 14" value={days || ""}
            onChange={(e) => onChange(Math.min(3650, Number(e.target.value.replace(/[^0-9]/g, ""))))}
            className="h-11 w-36 border-border bg-secondary/50" />
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {days === null ? "Pro never runs out." : "The time starts when the person claims the gift. After that they go back to free."}
      </p>
    </fieldset>
  );
}
