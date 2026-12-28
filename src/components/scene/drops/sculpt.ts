// Formes douces décrites par une distance signée, puis changées en maillage (« surface nets »). Aucun fichier à télécharger.

export type Field = (x: number, y: number, z: number) => number;

/** Union (k > 0) dont le raccord est arrondi sur `k`. */
export const blend = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Retire `b` de `a`, avec une arête arrondie. */
export const carve = (a: number, b: number, k: number) => -blend(-a, b, k);

export const ellipsoid =
  (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, turn = 0): Field =>
  (x, y, z) => {
    // `turn` : rotation dans le plan de face.
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const px = (c * (x - cx) + s * (y - cy)) / rx;
    const py = (c * (y - cy) - s * (x - cx)) / ry;
    const pz = (z - cz) / rz;
    const k0 = Math.hypot(px, py, pz);
    const k1 = Math.hypot(px / rx, py / ry, pz / rz);
    return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
  };

export const capsule =
  (a: readonly number[], b: readonly number[], radius: number): Field =>
  (x, y, z) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const p = [x - a[0], y - a[1], z - a[2]];
    const t = (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
    const h = Math.min(Math.max(t, 0), 1);
    return Math.hypot(p[0] - d[0] * h, p[1] - d[1] * h, p[2] - d[2] * h) - radius;
  };

type Triple = readonly [number, number, number];

export function sculpt(field: Field, min: Triple, max: Triple, step: number) {
  const size = min.map((m, i) => Math.ceil((max[i] - m) / step) + 1);
  const strides = [1, size[0], size[0] * size[1]];
  const total = strides[2] * size[2];
  const values = new Float32Array(total);
  const at = (i: number) => [
    i % size[0],
    Math.floor(i / strides[1]) % size[1],
    Math.floor(i / strides[2]),
  ];
  for (let i = 0; i < total; i++) {
    const [x, y, z] = at(i);
    values[i] = field(min[0] + x * step, min[1] + y * step, min[2] + z * step);
  }

  const gradient = (x: number, y: number, z: number) => {
    const e = step * 0.2;
    return [
      (field(x + e, y, z) - field(x - e, y, z)) / (2 * e),
      (field(x, y + e, z) - field(x, y - e, z)) / (2 * e),
      (field(x, y, z + e) - field(x, y, z - e)) / (2 * e),
    ];
  };

  const vertexOf = new Int32Array(total).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < total; i++) {
    const cell = at(i);
    if (cell.some((c, a) => c >= size[a] - 1)) continue;
    const sum = [0, 0, 0];
    let count = 0;
    for (let corner = 0; corner < 8; corner++) {
      for (let axis = 0; axis < 3; axis++) {
        if (corner & (1 << axis)) continue;
        const bits = [corner & 1, (corner >> 1) & 1, (corner >> 2) & 1];
        const from = i + bits[0] * strides[0] + bits[1] * strides[1] + bits[2] * strides[2];
        const a = values[from];
        const b = values[from + strides[axis]];
        if (a < 0 === b < 0) continue;
        for (let k = 0; k < 3; k++) sum[k] += bits[k] + (k === axis ? a / (a - b) : 0);
        count++;
      }
    }
    if (!count) continue;
    const p = sum.map((s, k) => min[k] + (cell[k] + s / count) * step);
    // Ramené sur la vraie surface : le grain de la grille disparaît.
    let g = [0, 1, 0];
    for (let pass = 0; pass < 3; pass++) {
      g = gradient(p[0], p[1], p[2]);
      const pull = field(p[0], p[1], p[2]) / Math.max(g[0] ** 2 + g[1] ** 2 + g[2] ** 2, 0.2);
      for (let k = 0; k < 3; k++) p[k] -= Math.min(Math.max(g[k] * pull, -step), step) * 0.8;
    }
    const length = Math.hypot(g[0], g[1], g[2]) || 1;
    vertexOf[i] = positions.length / 3;
    positions.push(...p);
    normals.push(g[0] / length, g[1] / length, g[2] / length);
  }

  const index: number[] = [];
  for (let i = 0; i < total; i++) {
    const cell = at(i);
    for (let axis = 0; axis < 3; axis++) {
      const b = (axis + 1) % 3;
      const c = (axis + 2) % 3;
      if (cell[axis] >= size[axis] - 1 || !cell[b] || !cell[c]) continue;
      const inside = values[i] < 0;
      if (inside === values[i + strides[axis]] < 0) continue;
      const quad = [i - strides[b] - strides[c], i - strides[c], i, i - strides[b]].map(
        (j) => vertexOf[j],
      );
      if (quad.includes(-1)) continue;
      if (!inside) quad.reverse();
      index.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    index: new Uint16Array(index),
  };
}
