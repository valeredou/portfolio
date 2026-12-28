import type { Vector3 } from "three";
import { mix, smoothstep } from "../geometry";
import { type Circle, liquidPath, type Pill, pillPath } from "./liquid";

/** Mêmes valeurs que dans Links.module.css. */
const HEIGHT = 60;
const BUTTON = 48;
const PITCH = 52;
const PAD = (HEIGHT - BUTTON) / 2;
const WIDTH = 3 * PITCH + BUTTON + 2 * PAD;
const bottom = (phone: boolean) => (phone ? 14 : 22);

const slot = (i: number): Circle => ({
  x: PAD + BUTTON / 2 + i * PITCH,
  y: HEIGHT / 2,
  r: BUTTON / 2,
});
const bar: Pill = { x: WIDTH / 2, y: HEIGHT / 2, halfWidth: WIDTH / 2, halfHeight: HEIGHT / 2 };

/**
 * Les gouttes en HTML : elles quittent le bord de l'écran, se rejoignent en bas de la fenêtre et fusionnent en une
 * barre. Tout est placé par rapport à la barre, qui est `fixed` : une fois formée, elle n'a plus besoin de script.
 */
export function createDock(dock: HTMLElement, phone: boolean) {
  const lens = dock.querySelector("[data-lens]") as HTMLElement;
  const edge = dock.querySelector("[data-edge]") as SVGSVGElement;
  const shadows = dock.querySelectorAll<HTMLElement>("[data-shadows] i");
  const links = dock.querySelectorAll("a");

  const render = (circles: Circle[], pill: Pill | null, merge: number, done: boolean) => {
    // La boîte du verre suit les gouttes : le flou du fond ne couvre jamais plus que nécessaire.
    const margin = 24;
    const all = done ? [slot(0), slot(3)] : circles;
    const left = Math.floor(Math.min(...all.map((c) => c.x - c.r)) - margin);
    const top = Math.floor(Math.min(...all.map((c) => c.y - c.r)) - margin);
    const width = Math.ceil(Math.max(...all.map((c) => c.x + c.r)) + margin) - left;
    const height = Math.ceil(Math.max(...all.map((c) => c.y + c.r)) + margin) - top;
    const moved = <T extends { x: number; y: number }>(shape: T): T => ({
      ...shape,
      x: shape.x - left,
      y: shape.y - top,
    });
    const path = done
      ? pillPath(moved(bar))
      : liquidPath(circles.map(moved), pill && moved(pill), merge);
    for (const { style } of [lens, edge]) {
      style.left = `${left}px`;
      style.top = `${top}px`;
      style.width = `${width}px`;
      style.height = `${height}px`;
    }
    lens.style.clipPath = `path("${path}")`;
    for (const shape of edge.querySelectorAll("path")) shape.setAttribute("d", path);
    circles.forEach(({ x, y, r }, i) => {
      const { style } = shadows[i];
      style.width = style.height = `${2 * r}px`;
      style.transform = `translate(${x - r}px, ${y - r}px)`;
      style.opacity = done ? "0" : "1";
    });
    const { style } = shadows[4];
    style.width = `${2 * (pill?.halfWidth ?? 0)}px`;
    style.height = `${2 * (pill?.halfHeight ?? 0)}px`;
    style.transform = pill
      ? `translate(${pill.x - pill.halfWidth}px, ${pill.y - pill.halfHeight}px)`
      : "";
    style.opacity = String(pill ? smoothstep(10, HEIGHT / 2, pill.halfHeight) : 0);
  };

  const placeLinks = (circles: Circle[]) => {
    circles.forEach(({ x, y, r }, i) => {
      const { style } = links[i];
      const size = Math.max(2 * r, 44);
      style.width = style.height = `${size}px`;
      style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`;
    });
  };

  const show = (glass: number, ready: boolean, docked: boolean) => {
    dock.style.setProperty("--glass", String(glass));
    // Le logo d'abord : le verre qui apparaît ne doit pas voiler celui de la 3D.
    dock.style.setProperty("--logo", String(Math.min(glass * 3, 1)));
    dock.dataset.ready = String(ready);
    dock.dataset.docked = String(docked);
  };

  return {
    /**
     * `home` : place des gouttes au bord de l'écran, en pixels de la fenêtre. `handoff` : de la 3D au HTML.
     * `ready` : les gouttes existent.
     */
    move(home: Vector3[], handoff: number, ready: number, travel: number, windowWidth: number) {
      const originX = (windowWidth - WIDTH) / 2;
      const originY = innerHeight - bottom(phone) - HEIGHT;
      const glass = smoothstep(0.55, 0.95, handoff) * ready;
      const circles = home.map(({ x, y, z }, i) => {
        // La plus basse part la première et va le plus loin : leurs chemins ne se croisent pas.
        const order = phone ? [0.06, 0, 0, 0.06][i] : (3 - i) * 0.05;
        const t = smoothstep(0.045 + order, 0.58 + order, travel);
        const to = slot(i);
        const from = { x: x - originX, y: y - originY };
        return {
          // Elle tombe d'abord, puis glisse vers le milieu.
          x: mix(from.x, to.x, t ** 1.25),
          y: mix(from.y, to.y, 1 - (1 - t) ** 1.25),
          r: mix(Math.min(z, 46), to.r, t),
        };
      });
      const joined = smoothstep(0.7, 0.93, travel);
      const pill = joined
        ? {
            ...{ x: bar.x, y: bar.y },
            halfWidth: mix(BUTTON / 2, WIDTH / 2, joined),
            halfHeight: mix(4, HEIGHT / 2, joined),
          }
        : null;
      placeLinks(circles);
      if (glass) render(circles, pill, mix(8, 30, smoothstep(0.5, 0.75, travel)), travel > 0.94);
      show(glass, ready > 0, travel > 0.4);
    },

    /** Dans la page : la barre reste, immobile. */
    settle() {
      const circles = [0, 1, 2, 3].map(slot);
      placeLinks(circles);
      render(circles, bar, 1, true);
      show(1, true, true);
    },
  };
}
