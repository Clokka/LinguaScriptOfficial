// One animal as a picture. He stands still. Tap him and he says hello once, then he is still again.
// Pictures: public/pets/hello/<name>-still.webp and <name>.webp (16 small pictures side by side), made
// from the .glb files. No live 3D, so nothing runs while nobody touches him. Rules: brand/README.md.
import { useEffect, useState } from "react";
import { levelColour } from "@/lib/chameleonLevel";
import { canHaveExtra, isShoe } from "@/lib/accessories";
import { SIDE } from "@/lib/giftLines";
import "./pets.css";

type Tone = ReturnType<typeof levelColour>;
/** Clothes are part of the picture: "-cap", then "-shoes" or "-shark-yellow" (every animal that can wear them has one). */
const dressed = (petId: string, wear: string[] = []) => {
  const shoe = wear.find((w) => isShoe(w) && canHaveExtra(petId, w));
  return `${wear.includes("trucker_hat") ? "-cap" : ""}${!shoe ? "" : shoe === "sneakers" ? "-shoes" : `-${shoe.replace("_", "-")}`}`;
};
export const helloPicture = (petId: string, tone: Tone = "green", wear?: string[]) => `/pets/hello/${petId === "chameleon" ? `chameleon-${tone}` : petId}${dressed(petId, wear)}`;

/** `hello` goes up by one each time he should say hello. 0 = stay still. */
export function PetHello({ petId, tone, hello, wear }: { petId: string; tone?: Tone; hello: number; wear?: string[] }) {
  const src = helloPicture(petId, tone, wear);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!hello || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let on = true;
    const strip = new Image();
    strip.onload = () => on && setMoving(true);
    strip.src = `${src}.webp`;
    return () => { on = false; setMoving(false); };
  }, [hello, src]);
  const side = wear?.find((w) => SIDE.includes(w));
  return (
    <span className="pt-hello" aria-hidden>
      {side && <img className="pt-side" src={`/gifts/p/${side}.webp`} alt="" />}
      {moving
        ? <img key={`${src}${hello}`} className="mv16" src={`${src}.webp`} alt="" onAnimationEnd={() => setMoving(false)} />
        : <img src={`${src}-still.webp`} alt="" width={240} height={240} />}
    </span>
  );
}
