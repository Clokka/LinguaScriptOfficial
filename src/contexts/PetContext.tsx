import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PETS } from "@/lib/pets";
import { claimFreeChameleon, hasPendingFreeChameleon } from "@/lib/freeChameleon";
import { toast } from "sonner";

// "perfect" is the chained 100% celebration
export type ReactionType = "celebrate" | "dance" | "wave" | "happy" | "excited" | "perfect" | "idle";

interface PetContextValue {
  activePet: string | null;
  setActivePet: (petId: string) => Promise<void>;
  petCollection: string[];
  addToCollection: (petId: string) => Promise<void>;
  /** What each of my animals has on, and what it owns but isn't wearing. */
  wear: Record<string, string[]>;
  clothes: Record<string, string[]>;
  loadWear: () => Promise<void>;
  setDressed: (petId: string, on: boolean) => Promise<boolean>;
  reaction: ReactionType;
  triggerReaction: (type: ReactionType, durationMs?: number) => void;
  isCompanionVisible: boolean;
}

export const PetContext = createContext<PetContextValue | null>(null);

const DEFAULT_PET_ID = "chameleon";

// Chameleon first — it is every learner's default companion.
const FREE_PET_IDS = [
  DEFAULT_PET_ID,
  ...PETS.filter((p) => p.unlock.type === "free" && p.id !== DEFAULT_PET_ID).map((p) => p.id),
];

// How long "perfect" lasts in total (3 chained animations × 3s each)
const PERFECT_DURATION = 9000;

export function PetProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [activePet, setActivePetState] = useState<string | null>(null);
  const [petCollection, setPetCollection] = useState<string[]>([]);
  const [equipment, setEquipment] = useState<{ pet_id: string; accessory_id: string; equipped: boolean }[]>([]);
  const [onNow, setOnNow] = useState<Record<string, string[]> | null>(null); // with lent and borrowed things worked out
  const [reaction, setReaction] = useState<ReactionType>("idle");
  const [isCompanionVisible, setIsCompanionVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) {
      const stored = localStorage.getItem("ls.pet.v1");
      if (stored) {
        try {
          const data = JSON.parse(stored);
          setActivePetState(data.activePet ?? DEFAULT_PET_ID);
          setPetCollection(data.collection ?? FREE_PET_IDS);
        } catch {
          setActivePetState(DEFAULT_PET_ID);
          setPetCollection(FREE_PET_IDS);
        }
      } else {
        setActivePetState(DEFAULT_PET_ID);
        setPetCollection(FREE_PET_IDS);
      }
      return;
    }

    const loadPets = async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("active_pet")
        .eq("user_id", user.id)
        .single();

      const currentActivePet = (profile as any)?.active_pet ?? null;

      const { data: collection } = await (supabase as any)
        .from("pet_collection")
        .select("pet_id")
        .eq("user_id", user.id);

      let ownedIds = (collection ?? []).map((r: any) => r.pet_id);

      if (ownedIds.length === 0) {
        for (const petId of FREE_PET_IDS) {
          try {
            await (supabase as any)
              .from("pet_collection")
              .insert({ user_id: user.id, pet_id: petId });
          } catch {}
        }
        ownedIds = FREE_PET_IDS;
      }

      setPetCollection(ownedIds);
      setActivePetState(currentActivePet ?? DEFAULT_PET_ID);
      if (!currentActivePet) {
        // Persist the chameleon as the default so every account has a pet.
        await supabase
          .from("profiles")
          .update({ active_pet: DEFAULT_PET_ID } as any)
          .eq("user_id", user.id);
      }
      setIsCompanionVisible(true);

      // "Keep my chameleon" was tapped before signing in: finish it now, wherever
      // sign-up led (onboarding, email link). The gift page shows its own message.
      if (hasPendingFreeChameleon()) {
        const { error } = await claimFreeChameleon();
        if (!error) {
          setPetCollection((prev) => (prev.includes(DEFAULT_PET_ID) ? prev : [...prev, DEFAULT_PET_ID]));
          if (!new URLSearchParams(window.location.search).has("claim") && !/^\/(gift|demo)$/.test(window.location.pathname)) {
            toast.success("Your free chameleon is in your account 🦎");
          }
        }
      }
    };

    loadPets();
  }, [user]);

  const loadWear = useCallback(async () => {
    if (!user) { setEquipment([]); return; }
    const { data } = await (supabase as any).from("pet_equipment").select("pet_id, accessory_id, equipped").eq("user_id", user.id);
    if (data) setEquipment(data);
    const worn = await (supabase as any).rpc("friends_wear");
    setOnNow(worn.error ? null : Object.fromEntries((worn.data ?? []).filter((w: any) => w.user_id === user.id).map((w: any) => [w.pet_id, w.wear])));
  }, [user]);
  useEffect(() => { void loadWear(); }, [loadWear]);

  const setDressed = useCallback(async (petId: string, on: boolean) => {
    if (!user) return false;
    const { error } = await (supabase as any).from("pet_equipment").update({ equipped: on }).eq("user_id", user.id).eq("pet_id", petId);
    if (!error) { setOnNow(null); setEquipment((all) => all.map((e) => (e.pet_id === petId ? { ...e, equipped: on } : e))); }
    return !error;
  }, [user]);

  const { wear, clothes } = useMemo(() => {
    const wear: Record<string, string[]> = {}, clothes: Record<string, string[]> = {};
    for (const e of equipment) { (clothes[e.pet_id] ??= []).push(e.accessory_id); if (e.equipped) (wear[e.pet_id] ??= []).push(e.accessory_id); }
    return { wear: onNow ?? wear, clothes };
  }, [equipment, onNow]);

  const setActivePet = useCallback(async (petId: string) => {
    setActivePetState(petId);
    setIsCompanionVisible(true);

    if (!user) {
      const stored = localStorage.getItem("ls.pet.v1");
      const data = stored ? JSON.parse(stored) : { collection: FREE_PET_IDS };
      localStorage.setItem("ls.pet.v1", JSON.stringify({ ...data, activePet: petId }));
      return;
    }

    await supabase
      .from("profiles")
      .update({ active_pet: petId } as any)
      .eq("user_id", user.id);
  }, [user]);

  const addToCollection = useCallback(async (petId: string) => {
    if (petCollection.includes(petId)) return;
    setPetCollection((prev) => [...prev, petId]);

    if (user) {
      try {
        await (supabase as any)
          .from("pet_collection")
          .insert({ user_id: user.id, pet_id: petId });
      } catch {}
    }
  }, [petCollection, user]);

  const triggerReaction = useCallback((type: ReactionType, durationMs?: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setReaction(type);
    setIsCompanionVisible(true);

    const duration = durationMs ?? (type === "perfect" ? PERFECT_DURATION : 3000);
    timerRef.current = setTimeout(() => setReaction("idle"), duration);
  }, []);

  return (
    <PetContext.Provider value={{
      activePet,
      setActivePet,
      petCollection,
      addToCollection,
      wear,
      clothes,
      loadWear,
      setDressed,
      reaction,
      triggerReaction,
      isCompanionVisible,
    }}>
      {children}
    </PetContext.Provider>
  );
}

export function usePet() {
  const ctx = useContext(PetContext);
  if (!ctx) throw new Error("usePet must be used within PetProvider");
  return ctx;
}
