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
  // Our own models (Jan 2027), the same slide in four colours so two friends can match.
  ...(["yellow", "mint", "pink", "grey"] as const).map((colour): AccessoryMeta => ({
    id: `shark_${colour}`,
    name: `Shark slides, ${colour}`,
    emoji: "🦈",
    slot: "feet",
    glbFile: `/accessories/SharkSlides-${colour}.glb`,
    perLimb: true,
  })),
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

/** Anything worn on the feet. An animal wears one pair at a time. */
export const isShoe = (id: string) => getAccessoryById(id)?.slot === "feet";

/** A fish, a squid and a snake can't wear shoes. */
export const canHaveExtra = (petId: string, extraId: string) => !isShoe(extraId) || !NO_FEET.includes(petId);
