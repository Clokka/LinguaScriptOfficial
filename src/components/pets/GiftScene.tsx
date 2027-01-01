// The gift, in 3D: a present opens, the animal walks in from the left, and when it is kept it jumps
// and brings the flowers. Everything stands still until somebody taps (brand/README.md), so the
// picture is only drawn while something moves. Heavy (three.js): load it with lazy().
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import gsap from "gsap";
import { attachAccessories } from "@/lib/petAccessoryLoader";
import { getPetById } from "@/lib/pets";
import { paintChameleon } from "@/lib/chameleonSkin";
import type { LevelColour } from "@/lib/chameleonLevel";

export interface GiftSceneHandle {
  /** The present opens and the animal walks in. */
  open: () => void;
  /** Two jumps, then the flowers grow. */
  celebrate: () => void;
}

interface Props {
  petId: string;
  extras: string[];
  /** The chameleon's colour is its owner's level. Leave it out for the green brand chameleon. */
  tone?: LevelColour;
  /** Skip the present: the animal is already here. */
  opened?: boolean;
  onReady?: () => void;
  onOpened?: () => void;
  onFlowers?: () => void;
}

const SIZE = 360;
const YAW = 0.5;
const FLOWERS = [
  { url: "/gifts/Rose.glb", height: 0.55, x: -0.85, turn: 0.35 },
  { url: "/gifts/Tulip.glb", height: 0.7, x: 0.85, turn: -0.4 },
];

/** Scales to `height` and stands the model on y = 0. */
function stand(model: THREE.Object3D, height: number) {
  model.scale.multiplyScalar(height / Math.max(new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y, 1e-4));
  const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  return new THREE.Group().add(model);
}

const GiftScene = forwardRef<GiftSceneHandle, Props>(({ petId, extras, tone = "green", opened = false, onReady, onOpened, onFlowers }, ref) => {
  const host = useRef<HTMLDivElement>(null);
  const moves = useRef<GiftSceneHandle>({ open: () => {}, celebrate: () => {} });
  const call = useRef({ onReady, onOpened, onFlowers });
  call.current = { onReady, onOpened, onFlowers };
  const startOpen = useRef(opened);
  const [flat, setFlat] = useState<"box" | "pet" | null>(null); // no 3D on this phone: pictures instead
  const key = [...extras].sort().join(",");

  useImperativeHandle(ref, () => ({ open: () => moves.current.open(), celebrate: () => moves.current.celebrate() }), []);

  useEffect(() => {
    const pet = getPetById(petId) ?? getPetById("chameleon")!;
    const chosen = key.split(",").filter(Boolean);
    let gone = false;
    const plain = () => {
      if (gone) return;
      setFlat(startOpen.current ? "pet" : "box");
      moves.current = { open: () => { setFlat("pet"); call.current.onOpened?.(); }, celebrate: () => call.current.onFlowers?.() };
      call.current.onReady?.();
    };

    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); } catch { plain(); return () => { gone = true; }; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(SIZE, SIZE, false);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
    host.current?.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x2e5d3a, 2.6));
    const sun = new THREE.DirectionalLight(0xfff2d6, 2.6);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0.95, 4.2);
    camera.lookAt(0, 0.8, 0);
    const draw = () => { if (!gone) renderer.render(scene, camera); };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let run: gsap.core.Timeline | null = null;

    (async () => {
      const loader = new GLTFLoader();
      const [animal, present, ...flowers] = await Promise.all([
        loader.loadAsync(pet.glbFile),
        startOpen.current ? null : loader.loadAsync("/gifts/Present.glb").catch(() => null),
        ...(chosen.includes("flowers") ? FLOWERS : []).map(async (f) => {
          const flower = stand((await loader.loadAsync(f.url)).scene, f.height);
          flower.position.x = f.x;
          flower.rotation.y = f.turn;
          return flower;
        }),
      ]);
      if (gone) return;
      const body = stand(animal.scene, 0.85);
      paintChameleon(animal.scene, tone);
      await attachAccessories(animal.scene, chosen, pet.id);
      if (gone) return;

      const mixer = new THREE.AnimationMixer(animal.scene);
      const clip = (name: string) => animal.animations.find((a) => a.name === name);
      const pose = (name: string, k: number) => {
        const c = clip(name) ?? clip("Idle_A");
        if (!c) return;
        mixer.stopAllAction();
        mixer.clipAction(c).reset().play();
        mixer.setTime(Math.min(k, 0.999) * c.duration);
      };
      /** Plays a move `times` times in `seconds`, then stands. */
      const move = (name: string, seconds: number, times: number, also?: (p: number) => void) => {
        const s = { p: 0 };
        return gsap.to(s, { p: 1, duration: seconds, ease: "none",
          onUpdate: () => { pose(name, (s.p * times) % 1); also?.(s.p); },
          onComplete: () => { pose("Idle_A", 0); also?.(1); draw(); } });
      };

      body.rotation.y = YAW;
      pose("Idle_A", 0);
      scene.add(body, ...flowers);
      flowers.forEach((f) => { f.visible = startOpen.current; });

      const box = present ? stand(present.scene, 0.9) : null;
      const lid = present && present.animations[0] ? { mixer: new THREE.AnimationMixer(present.scene), clip: present.animations[0] } : null;
      if (box) {
        body.visible = false;
        scene.add(box);
        if (lid) { const a = lid.mixer.clipAction(lid.clip); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); lid.mixer.setTime(0); }
      }

      moves.current = {
        open: () => {
          if (!box || body.visible) return;
          const here = () => { box.visible = false; body.visible = true; body.position.x = 0; body.rotation.y = YAW; pose("Idle_A", 0); draw(); call.current.onOpened?.(); };
          if (still) { here(); return; }
          const o = { t: 0 };
          run = gsap.timeline({ onUpdate: draw, onComplete: here })
            .to(o, { t: 1, duration: 0.9, ease: "none", onUpdate: () => lid?.mixer.setTime(o.t * lid.clip.duration * 0.999) })
            .to(box.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.35, ease: "back.in(1.6)" })
            .add(() => { box.visible = false; body.visible = true; body.rotation.y = 1.35; body.position.x = -2.1; })
            .add(move(clip("Walk") ? "Walk" : "Bounce", 1.5, 4, (p) => { body.position.x = -2.1 * (1 - p); }))
            .to(body.rotation, { y: YAW, duration: 0.25, ease: "power2.out" });
        },
        celebrate: () => {
          const grown = () => { flowers.forEach((f) => { f.visible = true; f.scale.setScalar(1); }); draw(); call.current.onFlowers?.(); };
          if (still) { grown(); return; }
          run = gsap.timeline({ onUpdate: draw, onComplete: draw })
            .add(move("Jump", 1.2, 2, (p) => { body.position.y = Math.abs(Math.sin(p * 2 * Math.PI)) * 0.18; }))
            .add(() => { body.position.y = 0; flowers.forEach((f) => { f.visible = true; f.scale.setScalar(0.001); }); call.current.onFlowers?.(); })
            .add(move("Clicked", 0.7, 1))
            .add(flowers.map((f, i) => gsap.to(f.scale, { x: 1, y: 1, z: 1, duration: 0.5, delay: i * 0.15, ease: "back.out(1.9)" })), "<");
        },
      };
      draw();
      call.current.onReady?.();
    })().catch((e) => { console.error("[gift] 3D didn't load", e); renderer.domElement.remove(); plain(); });

    return () => {
      gone = true;
      run?.kill();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [petId, key, tone]);

  return (
    <div ref={host} className="gf-scene" aria-hidden>
      {flat && <img src={flat === "pet" ? `/pets/thumbs/${petId}.webp` : "/gifts/present.svg"} alt="" />}
    </div>
  );
});
GiftScene.displayName = "GiftScene";
export default GiftScene;
