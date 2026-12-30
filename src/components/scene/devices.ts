import { Group, type Mesh, type MeshStandardMaterial, Vector3 } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Framing } from "./geometry";
import { type Keys, prepareKeys } from "./keyboard/keyboard";
import { type DeviceKind, downloadModel } from "./models";
import { createScreen } from "./screen";

// Tout ce qui dépend des modèles est ici : pour en changer, remplacer le fichier .glb et son entrée.
// MacBook : « MacBook Pro PROLED XDR », Ranguel. iPhone : « iPhone 12 Pro », DatSketch. Sketchfab, CC BY 4.0, allégés.

export type DeviceModel = {
  object: Group;
  /** Points de la page et onde du nom, voir screen.ts. */
  panel: ReturnType<typeof createScreen>;
  /** Touches du MacBook. */
  keys: Keys | null;
};

type Device = Framing & {
  /** Encoche centrée en haut, en part de la taille de l'écran ; arrondi en part de sa hauteur. */
  notch: { width: number; height: number; corner: number };
  /** Zone du nom sans points, en part de l'écran. À garder égale au CSS ([data-calm]). */
  calm: [number, number];
  /** Partie du trajet où le nom s'efface, pour ne pas passer sous l'encoche. */
  nameOut: [number, number];
  /** Lumière que l'écran renvoie sur le clavier. */
  glow: number;
  /** L'appareil, centre de l'écran à l'origine. */
  prepare(root: Group): Group;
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

function prepareMac(root: Group): Group {
  const scale = 9.68;
  eachMesh(root, (mesh, name) => {
    if (name === "OLED") {
      mesh.visible = false; // remplacé par screen.ts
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

  // Le modèle est fermé. Le capot reste fixe, centre de l'écran à l'origine ; le clavier pivote autour de la charnière.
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
  base.rotation.x = 1.88;

  const object = new Group();
  object.scale.setScalar(scale);
  object.rotation.x = -Math.PI / 2;
  object.position.set(0, -0.1095 * scale, 0.0051 * scale);
  object.add(lid, base);
  return object;
}

function preparePhone(root: Group): Group {
  eachMesh(root, (mesh, name) => {
    if (name === "Wallpaper") {
      mesh.visible = false; // remplacé par screen.ts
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
  object.add(root);
  return object;
}

export const devices: Record<DeviceKind, Device> = {
  mac: {
    screen: { halfWidth: 1.4626, halfHeight: 0.9622, cornerRadius: 0.07, hinge: 1.06 },
    nameSize: 0.142,
    cropTop: 0,
    rest: { yaw: -0.32, pitch: 0.36, tilt: 0.31, lift: 0.42 },
    flex: 0.07,
    zoom: [0.2, 0.98],
    slide: [0.24, 0.74],
    notch: { width: 0.122, height: 0.034, corner: 0.32 },
    calm: [0.68, 0.08],
    nameOut: [1, 2], // jamais : l'encoche est petite et le nom loin d'elle
    glow: 0.7,
    prepare: prepareMac,
  },
  phone: {
    screen: { halfWidth: 0.4766, halfHeight: 1.0243, cornerRadius: 0.1215, hinge: 0 },
    nameSize: 0.3,
    // L'encoche sort par le haut : elle ne passe jamais devant le contenu.
    cropTop: 0.043,
    // Toujours droit et de face.
    rest: { yaw: 0, pitch: 0, tilt: 0, lift: 0 },
    flex: 0,
    zoom: [0, 0.98],
    slide: [0.04, 0.7],
    notch: { width: 0.544, height: 0.043, corner: 0.54 },
    calm: [0.9, 0.2],
    nameOut: [0.2, 0.28],
    glow: 0,
    prepare: preparePhone,
  },
};

// Une promesse par modèle : deux demandes simultanées ne le préparent qu'une fois.
const models: Partial<Record<DeviceKind, Promise<DeviceModel>>> = {};

export function loadDevice(kind: DeviceKind) {
  models[kind] ??= downloadModel(kind)
    .then((file) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file, ""))
    .then((gltf) => {
      const panel = createScreen(devices[kind].screen);
      const object = new Group().add(devices[kind].prepare(gltf.scene), panel);
      return { object, panel, keys: kind === "mac" ? prepareKeys(object) : null };
    });
  return models[kind];
}
