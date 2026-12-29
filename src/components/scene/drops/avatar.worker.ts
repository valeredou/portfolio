import { blend, capsule, carve, ellipsoid, type Field, sculpt } from "./sculpt";

// Personnage stylisé, modelé à la main : cheveux courts bouclés, barbe courte, grand sourire, t-shirt noir.
// Le milieu de la tête est à l'origine, le visage vers +z.

const ramp = (from: number, to: number, x: number) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

const skull = ellipsoid(0, 0.05, -0.01, 0.365, 0.43, 0.4);
const jaw = ellipsoid(0, -0.21, 0.075, 0.275, 0.27, 0.29);
const chin = ellipsoid(0, -0.4, 0.2, 0.13, 0.08, 0.12);
const ears = [-1, 1].map((side) =>
  ellipsoid(side * 0.375, -0.05, -0.02, 0.06, 0.105, 0.075, side * -0.15),
);
const bridge = capsule([0, 0.02, 0.37], [0, -0.1, 0.415], 0.03);
const tip = ellipsoid(0, -0.105, 0.41, 0.062, 0.046, 0.05);
const neck = capsule([0, -0.3, -0.05], [0, -0.85, -0.07], 0.165);

const face: Field = (x, y, z) => {
  let d = blend(skull(x, y, z), jaw(x, y, z), 0.16);
  d = blend(d, chin(x, y, z), 0.12);
  d = blend(d, bridge(x, y, z), 0.05);
  return blend(d, tip(x, y, z), 0.04);
};
const skin: Field = (x, y, z) => {
  let d = face(x, y, z);
  for (const ear of ears) d = blend(d, ear(x, y, z), 0.04);
  return blend(d, neck(x, y, z), 0.07);
};

/** Ligne des cheveux : haute sur le front, dégagée aux tempes, puis derrière l'oreille. > 0 : cheveux. */
const hairline = (x: number, y: number, z: number) => {
  const front = y - 0.3 - 0.07 * Math.exp(-(((Math.abs(x) - 0.2) / 0.075) ** 2));
  const side = y + 0.02;
  const back = y + 0.32;
  const t = Math.min(Math.max((0.2 - z) / 0.12, 0), 1);
  const u = Math.min(Math.max((-0.06 - z) / 0.1, 0), 1);
  return (front * (1 - t) + side * t) * (1 - u) + back * u;
};

// Boucles : des boules réparties sur le dessus du crâne, plus grosses vers l'avant.
const curls = Array.from({ length: 150 }, (_, i) => {
  const y = 1 - (i + 0.5) / 105;
  const turn = i * 2.39996;
  const ring = Math.sqrt(Math.max(1 - y * y, 0));
  const jitter = 0.5 + 0.5 * Math.sin(i * 12.9898);
  const at = [
    ring * Math.cos(turn) * 0.375,
    0.05 + y * 0.445,
    -0.01 + ring * Math.sin(turn) * 0.41,
  ];
  const top = Math.min(Math.max((at[1] - 0.2) / 0.2, 0), 1);
  const lift = 1 + top * (0.07 + 0.05 * jitter);
  return {
    ...{ x: at[0] * lift, y: 0.05 + (at[1] - 0.05) * lift, z: at[2] * lift },
    radius: 0.034 + top * (0.036 + 0.022 * jitter),
  };
}).filter(({ x, y, z }) => hairline(x, y, z) > 0.03);

const hair: Field = (x, y, z) => {
  // Fond ras, pour qu'aucun trou ne laisse voir le crâne.
  const top = Math.min(Math.max((y - 0.24) / 0.16, 0), 1);
  let d = face(x, y, z) + 0.012 - (0.034 + 0.03 * top) * ramp(0, 0.035, hairline(x, y, z));
  for (const curl of curls) {
    const near = Math.hypot(x - curl.x, y - curl.y, z - curl.z) - curl.radius;
    if (near < d + 0.03) d = blend(d, near, 0.03);
  }
  return d;
};

const mouth = ellipsoid(0, -0.25, 0.4, 0.142, 0.058, 0.2);
/** Barbe courte : des favoris à la moustache, joues dégagées. > 0 : barbe. */
const beardline = (x: number, y: number) => {
  const a = Math.abs(x);
  const cheek = -0.17 + 0.23 * Math.min(Math.max((a - 0.17) / 0.17, 0), 1) ** 1.6;
  return cheek - y;
};
const beard: Field = (x, y, z) => {
  // Elle affleure sur les bords et s'épaissit vers le menton : aucune arête.
  const inside = ramp(0, 0.055, beardline(x, y)) * ramp(-0.05, 0.03, z - 0.02 - 0.12 * (y + 0.1));
  const under = 1 - ramp(-0.4, -0.5, y) * ramp(0.12, 0, z);
  const d = face(x, y, z) + 0.008 - (0.021 + 0.006 * ramp(-0.25, -0.42, y)) * inside * under;
  // Le nez reste devant la moustache.
  return carve(carve(d, mouth(x, y, z), 0.015), tip(x, y, z) - 0.012, 0.01);
};

const collar: Field = (x, y, z) => {
  const ring = Math.hypot(x / 1.08, z + 0.06) - 0.195;
  return Math.hypot(ring, y + 0.66 - 0.16 * z * -1) - 0.027;
};
const chest = ellipsoid(0, -1.08, -0.06, 0.64, 0.42, 0.33);
const trapezius = capsule([0, -0.72, -0.07], [0, -0.95, -0.07], 0.2);
const shirt: Field = (x, y, z) => {
  let d = blend(chest(x, y, z), trapezius(x, y, z), 0.16);
  d = carve(d, neck(x, y, z) - 0.022, 0.015);
  d = Math.max(d, y + 0.655 + 0.16 * z);
  return carve(blend(d, collar(x, y, z), 0.012), y + 1.1, 0.05);
};

/** Sourire ouvert : un croissant posé sur la peau, `out` en avant. */
const smile =
  (top: number, bottom: number, half: number, out: number): Field =>
  (x, y, z) => {
    const u = x / half;
    const upper = -0.222 + top - 0.018 * (1 - u * u);
    const lower = -0.222 - bottom * (1 - u * u);
    return (
      Math.max(
        y - upper - 0.018 * u * u,
        lower - y,
        Math.abs(x) - half,
        Math.abs(face(x, y, z)) - out,
        -z,
      ) * 0.7
    );
  };
const teeth = smile(0.006, 0.046, 0.112, 0.012);
const lips = smile(0.016, 0.066, 0.13, 0.006);

const mirrored =
  (field: Field): Field =>
  (x, y, z) =>
    field(Math.abs(x), y, z);
const eyes = mirrored(ellipsoid(0.13, 0.025, 0.374, 0.032, 0.04, 0.024));
const glints = mirrored(ellipsoid(0.122, 0.04, 0.397, 0.009, 0.01, 0.007));
const brows = mirrored((x, y, z) =>
  blend(
    capsule([0.078, 0.126, 0.383], [0.145, 0.143, 0.363], 0.02)(x, y, z),
    capsule([0.145, 0.143, 0.363], [0.21, 0.122, 0.323], 0.016)(x, y, z),
    0.02,
  ),
);

const parts = {
  skin: sculpt(skin, [-0.5, -0.95, -0.5], [0.5, 0.54, 0.54], 0.0351),
  hair: sculpt(hair, [-0.52, -0.38, -0.56], [0.52, 0.68, 0.52], 0.0257),
  beard: sculpt(beard, [-0.44, -0.56, -0.12], [0.44, 0.12, 0.5], 0.0182),
  shirt: sculpt(shirt, [-0.72, -1.14, -0.46], [0.72, -0.56, 0.34], 0.0297),
  lips: sculpt(lips, [-0.14, -0.33, 0.24], [0.14, -0.17, 0.46], 0.0108),
  teeth: sculpt(teeth, [-0.12, -0.3, 0.24], [0.12, -0.18, 0.46], 0.0095),
  eyes: sculpt(eyes, [-0.18, -0.04, 0.33], [0.18, 0.09, 0.42], 0.0149),
  glints: sculpt(glints, [-0.14, 0.02, 0.38], [0.14, 0.06, 0.41], 0.0068),
  brows: sculpt(brows, [-0.26, 0.06, 0.28], [0.26, 0.18, 0.44], 0.0162),
};

export type PartName = keyof typeof parts;
export type AvatarParts = typeof parts;

postMessage(parts);
