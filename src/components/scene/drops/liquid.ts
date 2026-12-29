// Contour de gouttes qui fusionnent, en tracé SVG : la même union adoucie que le verre des cases (glass/shader.ts).

export type Circle = { x: number; y: number; r: number };
export type Pill = { x: number; y: number; halfWidth: number; halfHeight: number };

const STEP = 3;

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const circlePath = ({ x, y, r }: Circle) =>
  `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`;

export const pillPath = ({ x, y, halfWidth: w, halfHeight: h }: Pill) =>
  `M${x - w + h} ${y - h}H${x + w - h}a${h} ${h} 0 0 1 0 ${2 * h}H${x - w + h}a${h} ${h} 0 0 1 0 ${-2 * h}z`;

/** `merge` : distance à laquelle deux formes s'attirent. */
export function liquidPath(circles: Circle[], pill: Pill | null, merge: number) {
  // Une goutte isolée est un vrai cercle ; seules celles qui se touchent demandent un calcul.
  const groups: Circle[][] = [];
  for (const circle of circles) {
    const near = groups.filter(
      (group) =>
        pill ||
        group.some((o) => Math.hypot(o.x - circle.x, o.y - circle.y) - o.r - circle.r < merge),
    );
    groups.push([circle, ...near.flat()]);
    for (const group of near) groups.splice(groups.indexOf(group), 1);
  }
  return groups
    .map((group) =>
      group.length === 1 && !pill ? circlePath(group[0]) : contour(group, pill, merge),
    )
    .join("");
}

function contour(circles: Circle[], pill: Pill | null, merge: number) {
  const distance = (x: number, y: number) => {
    let d = 1e4;
    for (const c of circles) d = smin(d, Math.hypot(x - c.x, y - c.y) - c.r, merge);
    if (pill) {
      const reach = Math.max(pill.halfWidth - pill.halfHeight, 0);
      const dx = Math.max(Math.abs(x - pill.x) - reach, 0);
      d = smin(d, Math.hypot(dx, y - pill.y) - pill.halfHeight, merge);
    }
    return d;
  };
  const boxes = circles.map(({ x, y, r }) => [x - r, y - r, x + r, y + r]);
  if (pill) {
    const { x, y, halfWidth: w, halfHeight: h } = pill;
    boxes.push([x - w, y - h, x + w, y + h]);
  }
  const margin = merge * 0.6 + 2 * STEP;
  const left = Math.min(...boxes.map((b) => b[0])) - margin;
  const top = Math.min(...boxes.map((b) => b[1])) - margin;
  const columns = Math.ceil((Math.max(...boxes.map((b) => b[2])) + margin - left) / STEP) + 1;
  const rows = Math.ceil((Math.max(...boxes.map((b) => b[3])) + margin - top) / STEP) + 1;
  const values = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      values[j * columns + i] = distance(left + i * STEP, top + j * STEP);
    }
  }

  // « Marching squares » : chaque case traversée relie deux de ses côtés, l'intérieur toujours du même côté.
  const next = new Map<number, number>();
  const sides: string[] = Array(16).fill("");
  sides[1] = "32";
  sides[2] = "21";
  sides[3] = "31";
  sides[4] = "10";
  sides[5] = "1032";
  sides[6] = "20";
  sides[7] = "30";
  sides[8] = "03";
  sides[9] = "02";
  sides[10] = "0321";
  sides[11] = "01";
  sides[12] = "13";
  sides[13] = "12";
  sides[14] = "23";
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < columns - 1; i++) {
      const at = j * columns + i;
      const inside = (k: number) => (values[k] < 0 ? 1 : 0);
      const pairs =
        sides[
          inside(at) * 8 + inside(at + 1) * 4 + inside(at + columns + 1) * 2 + inside(at + columns)
        ];
      // Côtés haut, droit, bas, gauche ; pair : horizontal, impair : vertical.
      const keys = [2 * at, 2 * (at + 1) + 1, 2 * (at + columns), 2 * at + 1];
      for (let k = 0; k < pairs.length; k += 2) {
        next.set(keys[Number(pairs[k])], keys[Number(pairs[k + 1])]);
      }
    }
  }
  const point = (key: number) => {
    const from = key >> 1;
    const to = from + (key & 1 ? columns : 1);
    const t = values[from] / (values[from] - values[to]);
    const x = left + ((from % columns) + (key & 1 ? 0 : t)) * STEP;
    const y = top + (Math.floor(from / columns) + (key & 1 ? t : 0)) * STEP;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  };
  let path = "";
  while (next.size) {
    const [start] = next.keys();
    const points: string[] = [];
    for (let key: number | undefined = start; key !== undefined; ) {
      points.push(point(key));
      const following = next.get(key);
      next.delete(key);
      key = following;
    }
    path += `M${points.join("L")}z`;
  }
  return path;
}
