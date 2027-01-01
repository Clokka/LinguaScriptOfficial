import * as THREE from "three";
import type { LevelColour } from "@/lib/chameleonLevel";

const HUE: Record<Exclude<LevelColour, "green">, [number, number, number]> = { red: [1, 0.06, 0], orange: [1, 0.54, 0] };

/** Paints the green parts of the 3D chameleon in the learner's level colour. Eyes and stripes stay. */
export function paintChameleon(model: THREE.Object3D, tone: LevelColour) {
  if (tone === "green") return;
  const to = HUE[tone];
  model.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined, img = m?.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    if (m?.name !== "M_Chameleon" || !m.map || !img?.width) return;
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const x = c.getContext("2d");
    if (!x) return;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const hi = p[i + 1], lo = Math.min(p[i], p[i + 2]);
      if (hi <= p[i] || hi <= p[i + 2] || hi - lo < 25) continue;
      for (let k = 0; k < 3; k++) p[i + k] = lo + (hi - lo) * to[k];
    }
    x.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = m.map.colorSpace; t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT;
    m.map = t;
    m.needsUpdate = true;
  });
}
