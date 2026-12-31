// One animal as a picture. He stands still. Tap him and he says hello once, then he is still again.
// Pictures: public/pets/hello/<name>-still.webp and <name>.webp (16 small pictures side by side), made
// from the .glb files. No live 3D, so nothing runs while nobody touches him. Rules: brand/README.md.
import { useEffect, useState } from "react";
import { levelColour } from "@/lib/chameleonLevel";

type Tone = ReturnType<typeof levelColour>;
export const helloPicture = (petId: string, tone: Tone = "green") => `/pets/hello/${petId === "chameleon" ? `chameleon-${tone}` : petId}`;

/** `hello` goes up by one each time he should say hello. 0 = stay still. */
export function PetHello({ petId, tone, hello }: { petId: string; tone?: Tone; hello: number }) {
  const src = helloPicture(petId, tone);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!hello || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let on = true;
    const strip = new Image();
    strip.onload = () => on && setMoving(true);
    strip.src = `${src}.webp`;
    return () => { on = false; setMoving(false); };
  }, [hello, src]);
  return (
    <span className="pt-hello" aria-hidden>
      {moving
        ? <img key={`${src}${hello}`} className="mv16" src={`${src}.webp`} alt="" onAnimationEnd={() => setMoving(false)} />
        : <img src={`${src}-still.webp`} alt="" width={240} height={240} />}
    </span>
  );
}
