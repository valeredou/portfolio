import { Group, type Mesh, MeshBasicMaterial, type MeshStandardMaterial, Vector3 } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Framing } from "./geometry";

// Tout ce qui dépend des modèles est ici : pour en changer, remplacer le fichier .glb et son entrée.
// MacBook : « MacBook Pro PROLED XDR », Ranguel. iPhone : « iPhone 12 Pro », DatSketch. Sketchfab, CC BY 4.0, allégés.

export type DeviceKind = "mac" | "phone";

export type DeviceModel = {
  object: Group;
  /** Matériau de l'écran, que la scène allume. */
  screen: MeshBasicMaterial;
  /** Ouverture du capot, de 0 à 1. */
  open(amount: number): void;
};

type Device = Framing & {
  url: string;
  /** Encoche redessinée par-dessus le HTML, en part de la taille de l'écran. */
  notch: { left: number; top: number; width: number; height: number; radius: string };
  /** Partie de l'arrivée pendant laquelle l'écran s'allume. */
  lightUp: [number, number];
  /** Lumière que l'écran renvoie sur le clavier. */
  glow: number;
  prepare(root: Group): DeviceModel;
};

const eachMesh = (
  root: Group,
  visit: (mesh: Mesh<Mesh["geometry"], MeshStandardMaterial>, name: string) => void,
) => {
  root.traverse((object) => {
    const mesh = object as Mesh<Mesh["geometry"], MeshStandardMaterial>;
    if (mesh.isMesh) visit(mesh, mesh.material.name);
  });
};

const screenMaterial = () => new MeshBasicMaterial({ color: 0x060709 });

function prepareMac(root: Group): DeviceModel {
  const scale = 9.68;
  const screen = screenMaterial();
  eachMesh(root, (mesh, name) => {
    if (name === "OLED") {
      (mesh as Mesh).material = screen;
      return;
    }
    mesh.material = mesh.material.clone();
    const { material } = mesh;
    if (name === "Backlight") material.emissiveIntensity = 0.25;
    if (name === "Apple_logo") {
      material.emissiveIntensity = 0;
      material.roughness = 0.12;
    }
    if (name === "Anodized_aluminum" || name === "top_case_speaker_grill") {
      material.color.multiplyScalar(1.12);
      material.metalness = 1;
      material.roughness = 0.36;
    }
    if (/Display_frame|Rubber_gasket/.test(name)) material.roughness = 0.18;
    for (const map of [material.map, material.emissiveMap]) if (map) map.anisotropy = 16;
  });

  // Le capot est fixe, centre de l'écran à l'origine ; c'est le clavier qui pivote autour de la charnière.
  const lid = root.getObjectByName("Lid_1");
  if (!lid?.parent) throw new Error("macbook.glb : capot « Lid_1 » introuvable");
  const base = new Group();
  const hinge = lid.position.clone();
  for (const part of lid.parent.children.filter((child) => child !== lid)) {
    part.position.sub(hinge);
    base.add(part);
  }
  lid.position.set(0, 0, 0);
  lid.rotation.set(0, 0, 0);

  const object = new Group();
  object.scale.setScalar(scale);
  object.rotation.x = -Math.PI / 2;
  object.position.set(0, -0.1095 * scale, 0.0051 * scale);
  object.add(lid, base);
  return {
    object,
    screen,
    open: (amount) => {
      base.rotation.x = 1.88 * amount;
    },
  };
}

function preparePhone(root: Group): DeviceModel {
  const screen = screenMaterial();
  eachMesh(root, (mesh, name) => {
    if (name === "Wallpaper") {
      (mesh as Mesh).material = screen;
      return;
    }
    mesh.material = mesh.material.clone();
    const { material } = mesh;
    material.transparent = false;
    if (name === "BodyFrame") {
      material.roughness = 0.16;
      material.color.set(0.16, 0.24, 0.31);
    }
    if (/bezel/.test(name)) {
      material.metalness = 0;
      material.roughness = 0.12;
    }
    if (name === "MicrophoneSpeaker") material.color.set(0.02, 0.02, 0.02);
  });
  root.position.add(new Vector3(-0.822, -46.686, -4.637));
  const object = new Group();
  object.scale.setScalar(1.06 / 49.2);
  object.rotation.z = Math.PI / 2; // couché, le haut du téléphone à gauche
  object.add(root);
  return { object, screen, open: () => {} };
}

export const devices: Record<DeviceKind, Device> = {
  mac: {
    url: "/models/macbook.glb",
    screen: { halfWidth: 1.4626, halfHeight: 0.9622, cornerRadius: 0.07, hinge: 1.06 },
    nameSize: 0.142,
    nameShift: 0,
    rest: { yaw: -0.32, pitch: 0.36, roll: 0, tilt: 0.31, lift: 0.42 },
    start: { roll: 0, tilt: -Math.PI / 2, size: 1 },
    notch: { left: 0.439, top: 0, width: 0.122, height: 0.034, radius: "0 0 6% 6% / 0 0 32% 32%" },
    lightUp: [0, 0.35],
    glow: 0.7,
    prepare: prepareMac,
  },
  phone: {
    url: "/models/iphone.glb",
    screen: { halfWidth: 1.0243, halfHeight: 0.4766, cornerRadius: 0.1215, hinge: 0 },
    nameSize: 0.132,
    nameShift: 0.02,
    rest: { yaw: -0.26, pitch: 0.2, roll: -0.05, tilt: 0, lift: 0 },
    start: { roll: -Math.PI / 2, tilt: 0, size: 0.62 },
    notch: { left: 0, top: 0.25, width: 0.041, height: 0.5, radius: "0 54% 54% 0 / 0 10% 10% 0" },
    lightUp: [-1, 0],
    glow: 0,
    prepare: preparePhone,
  },
};

// Une promesse par modèle : deux demandes simultanées ne le chargent qu'une fois.
const models: Partial<Record<DeviceKind, Promise<DeviceModel>>> = {};

export function loadDevice(kind: DeviceKind) {
  models[kind] ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(devices[kind].url)
    .then((gltf) => devices[kind].prepare(gltf.scene));
  return models[kind];
}
