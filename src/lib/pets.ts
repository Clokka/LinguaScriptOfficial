export type UnlockMethod =
  | { type: "free" }
  | { type: "level"; level: number }
  | { type: "streak"; days: number }
  | { type: "videos"; count: number }
  | { type: "achievement"; name: string }
  | { type: "seasonal"; event: string };

export interface PetMeta {
  id: string;
  name: string;
  emoji: string;
  description: string;
  glbFile: string;
  unlock: UnlockMethod;
  rarity: "common" | "uncommon" | "rare" | "legendary";
}

export const PETS: PetMeta[] = [
  {
    id: "sparrow",
    name: "Sparrow",
    emoji: "🐦",
    description: "Hello! I’m happy you’re here.",
    glbFile: "/pets/Sparrow_Animations.glb",
    unlock: { type: "free" },
    rarity: "common",
  },
  {
    id: "chameleon",
    name: "Chameleon",
    emoji: "🦎",
    description: "I’m learning too. We turn orange at B1 and green at C1.",
    glbFile: "/pets/Chameleon_Animations.glb",
    unlock: { type: "free" },
    rarity: "common",
  },
  {
    id: "colobus",
    name: "Colobus",
    emoji: "🐒",
    description: "I’m a bit quiet, but I like the company.",
    glbFile: "/pets/Colobus_Animations.glb",
    unlock: { type: "level", level: 10 },
    rarity: "uncommon",
  },
  {
    id: "muskrat",
    name: "Muskrat",
    emoji: "🐭",
    description: "I like to swim a little every day.",
    glbFile: "/pets/Muskrat_Animations.glb",
    unlock: { type: "streak", days: 7 },
    rarity: "uncommon",
  },
  {
    id: "pudu",
    name: "Pudu",
    emoji: "🦌",
    description: "I’m one of the smallest deer in the world.",
    glbFile: "/pets/Pudu_Animations.glb",
    unlock: { type: "videos", count: 10 },
    rarity: "rare",
  },
  {
    id: "herring",
    name: "Herring",
    emoji: "🐟",
    description: "I like it best when we swim together.",
    glbFile: "/pets/Herring_Animations.glb",
    unlock: { type: "videos", count: 25 },
    rarity: "rare",
  },
  {
    id: "inkfish",
    name: "Inkfish",
    emoji: "🦑",
    description: "I can change colour too.",
    glbFile: "/pets/Inkfish_Animations.glb",
    unlock: { type: "level", level: 20 },
    rarity: "legendary",
  },
  {
    id: "taipan",
    name: "Taipan",
    emoji: "🐍",
    description: "I’m from Australia, and I’m a little shy.",
    glbFile: "/pets/Taipan_Animations.glb",
    unlock: { type: "achievement", name: "Polyglot" },
    rarity: "legendary",
  },
  {
    id: "hedgehog",
    name: "Hedgehog",
    emoji: "🦔",
    description: "I’m small and a little shy. It’s nice to meet you.",
    glbFile: "/pets/Hedgehog_Animations.glb",
    unlock: { type: "seasonal", event: "Gifted" },
    rarity: "legendary",
  },
];

export function getPetById(id: string): PetMeta | undefined {
  return PETS.find((p) => p.id === id);
}

export function unlockLabel(unlock: UnlockMethod): string {
  switch (unlock.type) {
    case "free":
      return "Free";
    case "level":
      return `Reach level ${unlock.level}`;
    case "streak":
      return `${unlock.days} days in a row`;
    case "videos":
      return `Watch ${unlock.count} videos`;
    case "achievement":
      return "100 words in a week with friends"; // claim_friends_pet()
    case "seasonal":
      return "A gift from a friend";
  }
}

export const RARITY_COLORS: Record<PetMeta["rarity"], string> = {
  common: "text-slate-400 border-slate-400/30",
  uncommon: "text-emerald-400 border-emerald-400/30",
  rare: "text-blue-400 border-blue-400/30",
  legendary: "text-amber-400 border-amber-400/40",
};

export const RARITY_GLOW: Record<PetMeta["rarity"], string> = {
  common: "",
  uncommon: "shadow-[0_0_16px_rgba(52,211,153,0.15)]",
  rare: "shadow-[0_0_16px_rgba(96,165,250,0.2)]",
  legendary: "shadow-[0_0_24px_rgba(251,191,36,0.3)]",
};

/** Fired after moments that can earn a milestone pet (a level-up, a streak, a finished video). */
export const PET_MILESTONES_EVENT = "linguascript:check-pet-milestones";

/** Asks PetMilestoneUnlock to grant any level/streak/video pets the learner has earned. */
export function checkPetMilestones() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PET_MILESTONES_EVENT));
}
