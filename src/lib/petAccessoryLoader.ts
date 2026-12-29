import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getAccessoryById, type AccessoryMeta } from "./accessories";

/**
 * Dresses a 3D pet (hat, sneakers).
 *
 * Two things to know before changing this:
 *  - GLTFLoader removes the dots from bone names: "leg.F.L" in the file is
 *    "legFL" here. Always look bones up through findBone().
 *  - Bones carry their own turn and scale, so every piece is placed in world
 *    space first and then handed over with bone.attach(), which keeps it there.
 */
const FOOT_BONES = ["leg.F.L", "leg.F.R", "leg.B.L", "leg.B.R", "feet.L", "feet.R"];

/** Where the hat sits, in pet heights from the middle of the pet's feet. */
interface HatFit { y: number; z: number; width: number; pitch?: number }
const DEFAULT_HAT: HatFit = { y: 0.9, z: 0.2, width: 0.7 };
const HATS: Record<string, HatFit> = {
  sparrow: { y: 0.81, z: 0.2, width: 0.68 },
  chameleon: { y: 0.87, z: 0.5, width: 0.66, pitch: 0.25 },
  colobus: { y: 0.81, z: 0.5, width: 0.68, pitch: 0.05 },
  muskrat: { y: 0.82, z: 0.5, width: 0.8, pitch: 0.2 },
  pudu: { y: 0.88, z: 0.33, width: 0.46 },
  herring: { y: 0.58, z: 0.92, width: 0.6, pitch: 0.12 },
  inkfish: { y: 0.86, z: -0.2, width: 0.42, pitch: -0.45 },
  taipan: { y: 0.9, z: 0.52, width: 0.5, pitch: 0.1 },
  hedgehog: { y: 0.74, z: 0.34, width: 0.8, pitch: 0.3 },
};

const cache = new Map<string, Promise<THREE.Object3D>>();
const loader = new GLTFLoader();

function loadAccessoryScene(meta: AccessoryMeta): Promise<THREE.Object3D> {
  const hit = cache.get(meta.id);
  if (hit) return hit;
  const p = loader.loadAsync(meta.glbFile).then((gltf) => gltf.scene);
  p.catch(() => cache.delete(meta.id)); // a dropped connection must not stick
  cache.set(meta.id, p);
  return p;
}

/** A copy with its own materials, so fading one pet never fades another. */
function copyOf(source: THREE.Object3D) {
  const copy = source.clone(true);
  copy.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const own = (m: THREE.Material) => {
      const c = m.clone();
      c.userData.noTint = true;
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
  });
  return copy;
}

const boxOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);

/** Wraps a piece so (0,0,0) is the middle of its underside and `width` is its size. */
function fitted(source: THREE.Object3D, width: number) {
  const piece = copyOf(source);
  const size = boxOf(piece).getSize(new THREE.Vector3());
  piece.scale.multiplyScalar(width / Math.max(size.x, size.z, 1e-4));
  const box = boxOf(piece);
  const c = box.getCenter(new THREE.Vector3());
  piece.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  const holder = new THREE.Group();
  holder.add(piece);
  return holder;
}

function findBone(root: THREE.Object3D, name: string) {
  return root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
}

/** Middle of the lowest part of the skin this bone moves: the bone itself sits up by the hip. */
function pawOf(root: THREE.Object3D, bone: THREE.Object3D) {
  const points: THREE.Vector3[] = [];
  root.traverse((o) => {
    const skin = o as THREE.SkinnedMesh;
    if (!skin.isSkinnedMesh) return;
    const index = skin.skeleton.bones.indexOf(bone as THREE.Bone);
    const { position, skinIndex, skinWeight } = skin.geometry.attributes;
    if (index < 0 || !skinIndex || !skinWeight) return;
    for (let v = 0; v < position.count; v++) {
      let weight = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(v, k) === index) weight += skinWeight.getComponent(v, k);
      if (weight > 0.5) points.push(skin.localToWorld(skin.getVertexPosition(v, new THREE.Vector3())));
    }
  });
  if (!points.length) return bone.getWorldPosition(new THREE.Vector3());
  const ys = points.map((p) => p.y);
  const low = Math.min(...ys);
  const cut = low + (Math.max(...ys) - low) * 0.2;
  return new THREE.Box3().setFromPoints(points.filter((p) => p.y <= cut)).getCenter(new THREE.Vector3());
}

/** Call while the pet faces the camera and stands still. Returns a disposer. */
export async function attachAccessories(petRoot: THREE.Object3D, accessoryIds: string[], petId = ""): Promise<() => void> {
  const added: THREE.Object3D[] = [];
  const metas = accessoryIds.map(getAccessoryById).filter((m): m is AccessoryMeta => !!m);

  await Promise.all(metas.map(async (meta) => {
    try {
      const source = await loadAccessoryScene(meta);
      petRoot.updateWorldMatrix(true, false);
      petRoot.updateMatrixWorld(true); // this one also refreshes the skin, updateWorldMatrix doesn't
      const box = boxOf(petRoot);
      const height = Math.max(box.max.y - box.min.y, 1e-4);
      if (meta.slot === "feet") {
        for (const name of FOOT_BONES) {
          const bone = findBone(petRoot, name);
          if (!bone) continue;
          const paw = pawOf(petRoot, bone);
          const shoe = fitted(source, height * 0.34);
          shoe.position.set(paw.x, box.min.y - height * 0.02, paw.z);
          bone.attach(shoe);
          added.push(shoe);
        }
      } else if (meta.slot === "head") {
        const fit = HATS[petId] ?? DEFAULT_HAT;
        const c = box.getCenter(new THREE.Vector3());
        const hat = fitted(source, height * fit.width);
        hat.position.set(c.x, box.min.y + height * fit.y, c.z + height * fit.z);
        hat.rotation.x = fit.pitch ?? 0;
        (findBone(petRoot, "head") ?? findBone(petRoot, "body") ?? petRoot).attach(hat);
        added.push(hat);
      }
    } catch (err) {
      console.error(`[accessories] failed to attach ${meta.id}`, err);
    }
  }));

  return () => added.forEach((n) => n.removeFromParent());
}
