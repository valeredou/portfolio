import {
  BufferAttribute,
  type BufferGeometry,
  type Group,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  Vector3,
} from "three";
import { Spring } from "../drops/spring";
import { bridge } from "./bridge";
import {
  codes,
  createDouble,
  DOUBLE_CLICKED,
  DOUBLE_TYPED,
  keyFor,
  shortcutOn,
  written,
} from "./keys";

/** Course d'une touche, en mètres : celle d'un vrai MacBook. Le bas de la touche passe sous le fond du clavier. */
const DEPTH = 0.0011;
/** Durée minimale d'enfoncement, en ms : une frappe très brève se voit quand même. */
const HOLD = 70;

type Box = { left: number; right: number; back: number; front: number };

/**
 * Le modèle a toutes ses touches dans un seul maillage : retrouve les 78 formes séparées, les range comme `codes`,
 * et donne à chaque sommet le numéro de la sienne (attribut `press_key`).
 */
export function numberKeys(geometry: BufferGeometry): Box[] {
  const { position } = geometry.attributes;
  const { index } = geometry;
  if (!index) throw new Error("clavier : maillage sans index");
  const parent = new Int32Array(position.count);
  const find = (i: number) => {
    let at = i;
    while (parent[at] !== at) {
      parent[at] = parent[parent[at]];
      at = parent[at];
    }
    return at;
  };
  // Un même point est répété par face : on relie d'abord ceux qui sont à moins de 0,2 mm (3 mm entre deux touches).
  const seen = new Map<number, number>();
  const step = (value: number) => Math.round((value + 1) * 1000);
  for (let i = 0; i < position.count; i++) {
    const place =
      (step(position.getX(i)) * 65536 + step(position.getY(i))) * 65536 + step(position.getZ(i));
    const first = seen.get(place);
    if (first === undefined) seen.set(place, i);
    parent[i] = first ?? i;
  }
  for (let i = 0; i < index.count; i += 3) {
    const root = find(index.getX(i));
    parent[find(index.getX(i + 1))] = root;
    parent[find(index.getX(i + 2))] = root;
  }

  const shapes = new Map<number, Box>();
  for (let i = 0; i < position.count; i++) {
    const root = find(i);
    const x = position.getX(i);
    const z = position.getZ(i);
    const box = shapes.get(root);
    if (!box) shapes.set(root, { left: x, right: x, back: z, front: z });
    else {
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.back = Math.min(box.back, z);
      box.front = Math.max(box.front, z);
    }
  }
  if (shapes.size !== codes.length) throw new Error(`clavier : ${shapes.size} touches`);

  const fronts = [...shapes.values()].map((box) => box.front);
  const first = Math.min(...fronts);
  const pitch = (Math.max(...fronts) - first) / 5;
  const row = (box: Box) => Math.round((box.front - first) / pitch);
  const sorted = [...shapes].sort(
    // Les flèches haut et bas partagent la même colonne.
    ([, a], [, b]) => row(a) - row(b) || Math.round((a.left - b.left) * 100) || a.back - b.back,
  );
  const numbers = new Map(sorted.map(([root], i) => [root, i]));
  const keys = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) keys[i] = numbers.get(find(i)) as number;
  geometry.setAttribute("press_key", new BufferAttribute(keys, 1));
  return sorted.map(([, box]) => box);
}

export type Keys = ReturnType<typeof prepareKeys>;

/** Une fois par modèle, avant la compilation : les touches s'enfoncent dans le shader, en un seul dessin. */
export function prepareKeys(device: Group) {
  let caps: Mesh<BufferGeometry, MeshStandardMaterial> | undefined;
  device.traverse((object) => {
    const mesh = object as Mesh<BufferGeometry, MeshStandardMaterial>;
    if (mesh.isMesh && mesh.material.name === "Keycap") caps = mesh;
  });
  if (!caps) throw new Error("macbook.glb : touches « Keycap » introuvables");
  const mesh = caps;
  const start = performance.now();
  const boxes = numberKeys(mesh.geometry);
  performance.measure("keyboard", { start });

  /** Enfoncement de chaque touche, de 0 à 1. */
  const press = { value: new Float32Array(boxes.length) };
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.press = press;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nattribute float press_key; uniform float press[${boxes.length}]; varying float pressed;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\npressed = press[int(press_key + .5)]; transformed.y -= pressed * ${(DEPTH / mesh.scale.y).toFixed(6)};`,
      );
    // Au fond, elle reçoit moins de lumière et de reflets que ses voisines.
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float pressed;")
      .replace(
        "#include <opaque_fragment>",
        "outgoingLight *= 1. - .5 * pressed;\n#include <opaque_fragment>",
      );
  };
  return { mesh, boxes, press };
}

/** Le clavier du MacBook : ses touches suivent la souris, le doigt et les frappes, et « dd » ouvre le terminal. */
export function createKeyboard({ mesh, boxes, press }: Keys, invalidate: () => void) {
  const springs = boxes.map(() => new Spring(2600, 92));
  /** Qui tient quelle touche : un code du clavier ou un pointeur. */
  const held = new Map<string, number>();
  /** Fin de l'enfoncement minimal de chaque touche. */
  const until = new Float64Array(boxes.length);
  const moving = new Set<number>();
  const double = createDouble();
  let camera: PerspectiveCamera | null = null;
  let size = { width: 1, height: 1 };
  let reachable = false;

  const hold = (who: string, index: number) => {
    held.set(who, index);
    until[index] = performance.now() + HOLD;
    moving.add(index);
    invalidate();
  };
  const release = (who: string) => {
    if (held.delete(who)) invalidate();
  };
  const releaseAll = () => {
    if (!held.size) return;
    held.clear();
    invalidate();
  };

  const origin = new Vector3();
  const ray = new Vector3();
  const inverse = new Matrix4();
  const half = 0.0016 / mesh.scale.x;
  const top = 0.0006 / mesh.scale.y;
  /** Touche sous le pointeur ; -1 entre deux touches ou au bord du clavier ; null ailleurs. */
  const pick = ({ clientX, clientY, target }: MouseEvent) => {
    if (!reachable || !camera || (target as Element).closest?.("a, button, input, dialog > *"))
      return null;
    inverse.copy(mesh.matrixWorld).invert();
    origin.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
    ray
      .set((2 * clientX) / size.width - 1, 1 - (2 * clientY) / size.height, -1)
      .unproject(camera)
      .applyMatrix4(inverse)
      .sub(origin);
    const t = (top - origin.y) / ray.y;
    if (!(t > 0)) return null;
    const x = origin.x + t * ray.x;
    const z = origin.z + t * ray.z;
    const near = (box: Box, by: number) =>
      x > box.left - by && x < box.right + by && z > box.back - by && z < box.front + by;
    const index = boxes.findIndex((box) => near(box, half));
    if (index >= 0) return index;
    const [esc] = boxes;
    const last = boxes[boxes.length - 1];
    return near({ ...esc, right: last.right, front: last.front }, 4 * half) ? -1 : null;
  };

  const open = () => {
    if (!shortcutOn() || document.querySelector("dialog[open]")) return false;
    bridge.onOpen();
    return true;
  };

  return {
    /** Écoute la souris, le doigt et le clavier, sans jamais priver la page d'une frappe. Rend de quoi arrêter. */
    start() {
      const listening = new AbortController();
      const { signal } = listening;
      const options = { signal, capture: true, passive: true };
      /** Touche qui vient d'ouvrir le terminal : tenue, elle n'écrit pas dedans. */
      let opener = "";

      addEventListener(
        "keydown",
        (event) => {
          // Sur Mac, une touche relâchée pendant Cmd n'envoie rien : on relâche tout.
          if (event.metaKey || event.ctrlKey || event.altKey) return releaseAll();
          if (event.repeat && event.code === opener) event.preventDefault();
          const field = (event.target as Element).closest?.(
            "input, textarea, select, [contenteditable]",
          );
          const ours = field?.closest("[data-part=terminal]");
          if (!reachable || event.repeat || event.isComposing || (field && !ours)) return;
          const index = keyFor(event);
          if (index >= 0) hold(event.code, index);
          // Verr. Maj. n'envoie sa fin qu'à l'extinction.
          if (event.code === "CapsLock") held.delete(event.code);
          if (double(field ? -1 : index, event.timeStamp, DOUBLE_TYPED) && open()) {
            // Seule frappe retenue : le second « d » s'écrirait dans le champ qui vient de s'ouvrir.
            event.preventDefault();
            opener = event.code;
          }
        },
        { signal, capture: true },
      );
      addEventListener(
        "keyup",
        (event) => {
          release(event.code);
          if (event.code === opener) opener = "";
        },
        options,
      );
      addEventListener("blur", releaseAll, { signal });

      addEventListener(
        "pointerdown",
        (event) => {
          const index = event.button ? null : pick(event);
          if (index === null || index < 0) return;
          hold(`pointer${event.pointerId}`, index);
          if (document.querySelector("dialog[open]")) bridge.onType(written(index));
          else if (double(index, event.timeStamp, DOUBLE_CLICKED)) open();
        },
        options,
      );
      addEventListener("pointerup", (event) => release(`pointer${event.pointerId}`), options);
      addEventListener(
        "pointercancel",
        (event) => {
          release(`pointer${event.pointerId}`);
          double(-1, 0, 0); // le doigt faisait défiler la page
        },
        options,
      );
      // Un double clic ne sélectionne pas de texte et ne retire pas le focus ; un clic à côté d'une touche
      // ne ferme pas le terminal.
      for (const type of ["mousedown", "click"] as const) {
        addEventListener(type, (event) => pick(event) !== null && event.preventDefault(), {
          signal,
          capture: true,
        });
      }
      const { style } = document.documentElement;
      addEventListener(
        "pointermove",
        (event) => {
          if (event.pointerType !== "mouse" || event.buttons) return;
          const index = pick(event);
          style.cursor = index !== null && index >= 0 ? "pointer" : "";
        },
        options,
      );
      return () => {
        listening.abort();
        style.cursor = "";
        reachable = false;
      };
    },

    /** Avant chaque dessin. Rend vrai tant qu'une touche bouge ou attend sa fin. */
    update(
      view: { camera: PerspectiveCamera; width: number; height: number } | null,
      elapsed: number,
      reduced: boolean,
    ) {
      reachable = !!view;
      if (view) {
        camera = view.camera;
        size = view;
      } else held.clear();
      const now = performance.now();
      const down = new Set(held.values());
      let busy = false;
      for (const index of moving) {
        const waiting = !down.has(index) && now < until[index];
        const target = view && (waiting || down.has(index)) ? 1 : 0;
        const moves = springs[index].step(target, elapsed, reduced || !view);
        press.value[index] = springs[index].value;
        if (moves || waiting) busy = true;
        else if (!target) moving.delete(index);
      }
      return busy;
    },
  };
}
