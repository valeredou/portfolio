import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  type Object3D,
} from "three";
import type { AvatarParts, PartName } from "./avatar.worker";

const paint = (color: string, glow = "#000000", roughness = 0.45) =>
  new MeshPhysicalMaterial({ color: new Color(color), emissive: new Color(glow), roughness });

let parts: Promise<AvatarParts> | undefined;

/** Modelé hors du fil principal : le calcul bloquerait la page plusieurs dixièmes de seconde. */
const sculptParts = () =>
  new Promise<AvatarParts>((resolve, reject) => {
    const worker = new Worker(new URL("./avatar.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      resolve(data);
      worker.terminate();
    };
    worker.onerror = () => reject(new Error("avatar.worker"));
  });

/** Haut d'environ 1,7 : sommet des cheveux vers 0,6, socle à -1,1. */
export async function loadAvatar(): Promise<Object3D> {
  parts ??= sculptParts();
  // Une part de lumière propre : la boîte à lumière du studio éclaire surtout le dessus.
  const materials: Record<PartName, MeshPhysicalMaterial> = {
    skin: paint("#f3cdb6", "#6a4a3c"),
    hair: paint("#6a4a30", "#1a0f06", 0.5),
    beard: paint("#bd9169", "#33200f", 0.7),
    shirt: paint("#121316", "#000000", 0.55),
    lips: paint("#c9796d", "#40201b"),
    teeth: paint("#ffffff", "#8a8784", 0.3),
    eyes: paint("#15181d", "#000000", 0.15),
    glints: paint("#ffffff", "#ffffff"),
    brows: paint("#bd9169", "#1d1209", 0.6),
  };
  const group = new Group();
  for (const [name, { positions, normals, index }] of Object.entries(await parts)) {
    const geometry = new BufferGeometry()
      .setAttribute("position", new BufferAttribute(positions, 3))
      .setAttribute("normal", new BufferAttribute(normals, 3))
      .setIndex(new BufferAttribute(index, 1));
    group.add(new Mesh(geometry, materials[name as PartName]));
  }
  return group;
}
