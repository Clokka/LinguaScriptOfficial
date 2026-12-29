export type AccessorySlot = "head" | "feet" | "body";

export interface AccessoryMeta {
  id: string;
  name: string;
  emoji: string;
  slot: AccessorySlot;
  glbFile: string;
  /** How many instances to spawn (e.g. one shoe per foot = 4 on a quadruped). */
  perLimb?: boolean;
}

export const ACCESSORIES: AccessoryMeta[] = [
  {
    id: "sneakers",
    name: "Cartoon Sneakers",
    emoji: "👟",
    slot: "feet",
    glbFile: "/accessories/Sneakers.glb",
    perLimb: true,
  },
  {
    id: "trucker_hat",
    name: "Trucker Hat",
    emoji: "🧢",
    slot: "head",
    glbFile: "/accessories/TruckerHat.glb",
  },
];

export function getAccessoryById(id: string): AccessoryMeta | undefined {
  return ACCESSORIES.find((a) => a.id === id);
}

/** Extras you can add to a gift. Flowers stand beside the pet, the rest is worn. */
export const GIFT_EXTRAS: { id: string; name: string; emoji: string }[] = [
  ...ACCESSORIES,
  { id: "flowers", name: "Flowers", emoji: "💐" },
];

const NO_FEET = ["herring", "inkfish", "taipan"];

/** A fish, a squid and a snake can't wear shoes. */
export const canHaveExtra = (petId: string, extraId: string) => extraId !== "sneakers" || !NO_FEET.includes(petId);
