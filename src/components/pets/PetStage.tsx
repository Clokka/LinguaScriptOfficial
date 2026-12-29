// The pet you picked, in 3D, wearing what you ticked. One canvas for the whole
// picker: it draws only while something moves, then stands still. Heavy
// (three.js), so always load it with lazy().
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { attachAccessories } from "@/lib/petAccessoryLoader";
import { getPetById } from "@/lib/pets";

const FLOWERS = [
  { url: "/gifts/Rose.glb", height: 0.55, x: -0.85, turn: 0.35 },
  { url: "/gifts/Tulip.glb", height: 0.7, x: 0.85, turn: -0.4 },
];

const loader = new GLTFLoader();

/** Scales to `height` and stands the model on y = 0. */
function stand(model: THREE.Object3D, height: number) {
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  model.scale.multiplyScalar(height / Math.max(size.y, 1e-4));
  const box = new THREE.Box3().setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  const holder = new THREE.Group();
  holder.add(model);
  return holder;
}

interface Stage { scene: THREE.Scene; draw: () => void }

export default function PetStage({ petId, extras, size = 240 }: { petId: string; extras: string[]; size?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [flat, setFlat] = useState(false); // no 3D on this device, or the model didn't load
  const pet = getPetById(petId);
  const extrasKey = [...extras].sort().join(",");

  useEffect(() => {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      setFlat(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(size, size);
    host.current?.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x2e5d3a, 2.6));
    const sun = new THREE.DirectionalLight(0xfff2d6, 2.6);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0.95, 3.9);
    camera.lookAt(0, 0.5, 0);
    setStage({ scene, draw: () => renderer.render(scene, camera) });
    return () => {
      setStage(null);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [size]);

  useEffect(() => {
    if (!stage || !pet) return;
    let gone = false;
    let raf = 0;
    const shown: THREE.Object3D[] = [];
    const chosen = extrasKey.split(",").filter(Boolean);
    setFlat(false);
    (async () => {
      const [gltf, ...flowers] = await Promise.all([
        loader.loadAsync(pet.glbFile),
        ...(chosen.includes("flowers") ? FLOWERS : []).map(async (f) => {
          const flower = stand((await loader.loadAsync(f.url)).scene, f.height);
          flower.position.x = f.x;
          flower.rotation.y = f.turn;
          return flower;
        }),
      ]);
      const body = stand(gltf.scene, 0.85);
      await attachAccessories(gltf.scene, chosen, pet.id);
      if (gone) return;
      body.rotation.y = 0.5; // a little from the side, so you see more than his face
      shown.push(body, ...flowers);
      stage.scene.add(...shown);

      // One hello, then he stands still.
      const mixer = new THREE.AnimationMixer(gltf.scene);
      const clip = (name: string) => gltf.animations.find((a) => a.name === name);
      const still = () => {
        const idle = clip("Idle_A");
        mixer.stopAllAction();
        if (idle) mixer.clipAction(idle).play();
        mixer.update(0);
        stage.draw();
      };
      const hello = clip("Bounce");
      if (!hello || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return still();
      mixer.clipAction(hello).play();
      const start = performance.now();
      let last = start;
      const tick = (now: number) => {
        if (now - start > Math.max(900, hello.duration * 1000)) return still();
        mixer.update(Math.max(0, now - last) / 1000);
        last = now;
        stage.draw();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    })().catch((err) => {
      console.error("[pet stage]", err);
      if (!gone) setFlat(true);
    });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      shown.forEach((o) => o.removeFromParent());
    };
  }, [stage, pet, extrasKey]);

  return (
    <div ref={host} role="img" aria-label={pet?.name} className="relative mx-auto" style={{ width: size, height: size }}>
      {flat && <img src={`/pets/thumbs/${petId}.webp`} alt="" className="absolute inset-0 m-auto w-2/3" />}
    </div>
  );
}
