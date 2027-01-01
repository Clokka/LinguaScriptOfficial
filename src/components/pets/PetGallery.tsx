// My animals: pick the animal that is your picture everywhere. Black look, no live 3D (see PetHello).
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { usePet } from "@/contexts/PetContext";
import { levelColour } from "@/lib/chameleonLevel";
import { PETS, getPetById, unlockLabel } from "@/lib/pets";
import { GiftPetModal } from "./GiftPetModal";
import { PetHello, helloPicture } from "./PetHello";
import "./pets.css";

interface PetGalleryProps {
  open: boolean;
  onClose: () => void;
  /** The learner's level, for the chameleon's colour. */
  level?: string;
}

export function PetGallery({ open, onClose, level = "a1" }: PetGalleryProps) {
  const { activePet, setActivePet, petCollection, wear, clothes, setDressed } = usePet();
  const [picked, setPicked] = useState(activePet ?? "chameleon");
  const [hello, setHello] = useState(0);
  const [gifting, setGifting] = useState(false);

  useEffect(() => { if (open) { setPicked(activePet ?? "chameleon"); setHello(0); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const tone = levelColour(level);
  const pet = getPetById(picked) ?? getPetById("chameleon")!;
  const mine = petCollection.includes(pet.id), active = pet.id === activePet;
  const pets = [...PETS].sort((a, b) => Number(petCollection.includes(b.id)) - Number(petCollection.includes(a.id)));

  const tap = (id: string) => { setPicked(id); setHello((n) => (petCollection.includes(id) ? n + 1 : 0)); };
  const choose = async () => { await setActivePet(pet.id); toast(`${pet.name} is with you now.`); onClose(); };

  const have = petCollection.filter((id) => getPetById(id)).length, left = PETS.length - have;
  const has = clothes[pet.id]?.length, on = !!wear[pet.id]?.length;
  const dress = async () => { if (!(await setDressed(pet.id, !on))) toast.error("That didn’t work. Please try again."); };

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="pt-box">
          <DialogTitle className="pt-h">My animals</DialogTitle>
          <DialogDescription className="pt-s">{left > 0 ? `${have} with you, ${left} more to meet` : `All ${have} are with you`}</DialogDescription>

          <div className="pt-top">
            <button type="button" className={mine ? "" : "no"} disabled={!mine} aria-label={`Say hello to ${pet.name}`} onClick={() => setHello((n) => n + 1)}>
              <PetHello petId={pet.id} tone={tone} hello={mine ? hello : 0} wear={wear[pet.id]} />
            </button>
            <h3>{pet.name}</h3>
            <p>{mine ? pet.description : unlockLabel(pet.unlock)}</p>
            {mine && !active && <button type="button" className="pt-go" onClick={choose}>Make this one mine</button>}
            {active && <span className="pt-on">This one’s mine</span>}
            {mine && !!has && <button type="button" className="pt-dress" onClick={dress}>{on ? "No outfit today" : "Put the outfit on"}</button>}
            {mine && <button type="button" className="pt-gift" onClick={() => setGifting(true)}>Give one to a friend</button>}
          </div>

          <div className="pt-grid">
            {pets.map((p) => {
              const own = petCollection.includes(p.id);
              return (
                <button type="button" key={p.id} className={own ? "" : "no"} aria-pressed={p.id === pet.id} onClick={() => tap(p.id)}
                  aria-label={own ? `${p.name}${p.id === activePet ? ", your picture" : ""}` : `${p.name}, locked. ${unlockLabel(p.unlock)}`}>
                  <img src={`${helloPicture(p.id, tone, own ? wear[p.id] : undefined)}-still.webp`} alt="" width={240} height={240} />
                  <b>{p.name}</b>
                  {!own && <small>{unlockLabel(p.unlock)}</small>}
                  {p.id === activePet && <i aria-hidden />}
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
      {gifting && <GiftPetModal open onClose={() => setGifting(false)} petId={pet.id} />}
    </>
  );
}
