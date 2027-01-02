import { lazy, Suspense } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { PETS, getPetById } from "@/lib/pets";
import { GIFT_EXTRAS, canHaveExtra, isShoe } from "@/lib/accessories";

const PetStage = lazy(() => import("@/components/pets/PetStage"));

export interface Gift { petId: string; extras: string[] }

/** Choose the animal and what comes with it; the 3D picture is what the person will unwrap. */
export function GiftPicker({ gift, onChange }: { gift: Gift; onChange: (g: Gift) => void }) {
  const pickPet = (petId: string) => onChange({ petId, extras: gift.extras.filter((e) => canHaveExtra(petId, e)) });
  // One pair of shoes at a time: picking another pair swaps them.
  const toggle = (id: string) =>
    onChange({ ...gift, extras: gift.extras.includes(id) ? gift.extras.filter((e) => e !== id) : [...gift.extras.filter((e) => !(isShoe(id) && isShoe(e))), id] });

  return (
    <div className="grid gap-4 sm:grid-cols-[240px_1fr]">
      <div className="rounded-xl border border-border bg-secondary/40">
        <Suspense fallback={<div className="h-60" />}>
          <PetStage petId={gift.petId} extras={gift.extras} />
        </Suspense>
      </div>
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-foreground">Animal</legend>
          <div className="grid grid-cols-3 gap-2">
            {PETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={gift.petId === p.id}
                onClick={() => pickPet(p.id)}
                className={cn(
                  "flex min-w-0 flex-col items-center rounded-xl border-2 px-1 pb-2 pt-1 text-xs font-semibold text-foreground",
                  gift.petId === p.id ? "border-primary bg-primary/10" : "border-border bg-card",
                )}
              >
                <img src={`/pets/thumbs/${p.id}.webp`} alt="" width={64} height={64} loading="lazy" />
                {p.name}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-foreground">Extras</legend>
          <div className="flex flex-wrap gap-2">
            {GIFT_EXTRAS.filter((e) => canHaveExtra(gift.petId, e.id)).map((e) => (
              <label key={e.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-foreground">
                <Checkbox checked={gift.extras.includes(e.id)} onCheckedChange={() => toggle(e.id)} />
                {e.emoji} {e.name}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}

/** "Hedgehog + Trucker Hat, Flowers" for the list of links. */
export function giftName(petId: string, extras?: string[] | null) {
  const names = (extras ?? []).map((id) => GIFT_EXTRAS.find((e) => e.id === id)?.name ?? id);
  return [getPetById(petId)?.name ?? petId, names.join(", ")].filter(Boolean).join(" + ");
}
