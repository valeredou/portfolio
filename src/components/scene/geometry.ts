// Géométrie du parcours, sans Three.js : la même pose sert à dessiner l'appareil et à poser le HTML dessus.

/** Écran d'un appareil, en unités de la scène, centré sur l'origine et tourné vers +z. */
export type ScreenSize = {
  /** Demi-largeur et demi-hauteur. */
  halfWidth: number;
  halfHeight: number;
  cornerRadius: number;
  /** Distance entre le centre de l'écran et la charnière ; 0 sans charnière. */
  hinge: number;
};

/** Placement d'un appareil dans la page. */
export type Framing = {
  screen: ScreenSize;
  /** Taille du nom, en part de la largeur de l'écran. À garder égale au CSS (--name-ratio). */
  nameSize: number;
  /** Haut de l'écran qui sort de la fenêtre à la fin du trajet, en part de sa hauteur. */
  cropTop: number;
  /** Pose au repos, que le défilement ramène de face. */
  rest: { yaw: number; pitch: number; tilt: number; lift: number };
  /** De combien l'écran bascule quand le nom s'y pose. */
  flex: number;
  /** Parties du trajet où l'écran grandit, et où le nom laisse place aux rubriques. */
  zoom: [number, number];
  slide: [number, number];
};

/** Ce que le CSS a décidé : la scène se cale dessus, pas l'inverse. */
export type Measures = {
  width: number;
  height: number;
  name: { x: number; y: number; fontSize: number };
};

export type Pose = {
  scale: number;
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  tilt: number;
  lift: number;
};

export type Layout = {
  width: number;
  height: number;
  /** Écran de l'appareil en pixels de page : il recouvre exactement la fenêtre à la fin du trajet. */
  screen: { width: number; height: number; radius: number; hinge: number };
  /** Milieu de l'écran dans la fenêtre à la fin du trajet. */
  endY: number;
  slide: [number, number];
  /** Du nom aux rubriques, dans la bande de contenu : un multiple de DOT_PITCH, pour des points alignés sur la page. */
  gap: number;
  /** Pixels par unité : au repos, puis à la fin du trajet. */
  restScale: number;
  fullScale: number;
  /** Centre du nom dans la bande de contenu qui défile sur l'écran. */
  name: { x: number; y: number; fontSize: number };
  at: { x: number; y: number };
};

type Rect = { x: number; y: number; width: number; height: number };

/** Transformation projective : trois colonnes [x, y, w]. */
type Column = [number, number, number];
export type Projection = [Column, Column, Column];

export const CAMERA_DISTANCE = 11;
/** Écart des points, comme dans glass/shader.ts et .paper. */
const DOT_PITCH = 22;

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

export function createLayout({ width, height, name }: Measures, framing: Framing): Layout {
  const { halfWidth, halfHeight, cornerRadius, hinge } = framing.screen;
  const { cropTop, slide } = framing;
  const fullScale = Math.max(width / halfWidth, height / (halfHeight * (1 - cropTop))) / 2;
  const screen = {
    width: 2 * halfWidth * fullScale,
    height: 2 * halfHeight * fullScale,
    radius: cornerRadius * fullScale,
    hinge,
  };
  const restScale = name.fontSize / (framing.nameSize * 2 * halfWidth);
  const shrink = restScale / fullScale;
  const endY = (height - cropTop * screen.height) / 2;
  const gap = Math.ceil(screen.height / DOT_PITCH) * DOT_PITCH;
  const stripName = {
    x: width / 2,
    y: endY - gap,
    fontSize: name.fontSize / shrink,
  };
  const layout: Layout = {
    width,
    height,
    screen,
    endY,
    slide,
    gap,
    restScale,
    fullScale,
    name: stripName,
    at: { x: width / 2, y: 0 },
  };
  // L'appareil se place autour du nom déjà affiché : sa hauteur est celle qui fait coïncider les deux.
  const atRest = screenProjection(layout, createPose(layout, framing, 0), visibleRect(layout, 0).y);
  const [, y] = project(atRest, layout.name);
  layout.at.y = name.y - y;
  return layout;
}

/** `travel` : trajet du défilement, de 0 à 1. */
export function createPose(layout: Layout, framing: Framing, travel: number): Pose {
  const { rest } = framing;
  const facing = 1 - smoothstep(0, 0.42, travel);
  const zoom = smoothstep(...framing.zoom, travel);
  return {
    scale: layout.restScale * (layout.fullScale / layout.restScale) ** zoom,
    x: mix(layout.at.x, layout.width / 2, zoom),
    y: mix(layout.at.y, layout.endY, zoom),
    yaw: rest.yaw * facing,
    pitch: rest.pitch * facing,
    tilt: rest.tilt * facing,
    lift: rest.lift * facing,
  };
}

/** Moment où le nom touche l'écran, puis fin de l'arrivée, en secondes. */
const LANDING = 1.05;
export const ARRIVAL_END = 2.5;

/**
 * L'arrivée : la page recule et devient l'écran de l'appareil. Le nom reste en avant, puis tombe à sa place.
 * `device` et `name` : chemin restant, de 1 (à plat, sur toute la page) à 0 (au repos).
 * `push` : recul de l'appareil sous le poids du nom. `ripple` : secondes depuis le contact.
 */
export function arrivalAt(seconds: number) {
  const t = Math.max(seconds, 0);
  const fall = Math.min(Math.max((t - 0.12) / (LANDING - 0.12), 0), 1);
  const ripple = Math.max(t - LANDING, 0);
  return {
    device:
      t < ARRIVAL_END ? Math.exp(-5 * t) * (Math.cos(3.6 * t) + (5 / 3.6) * Math.sin(3.6 * t)) : 0,
    name: 1 - fall ** 2.4,
    push: t < ARRIVAL_END ? 1.6 * Math.exp(-6.5 * ripple) * Math.sin(14 * ripple) : 0,
    ripple,
  };
}

/** Pose à `left` du chemin entre `pose` et une vue de face : `scale`, `x`, `y`. */
export function approach(
  pose: Pose,
  from: { scale: number; x: number; y: number },
  left: number,
): Pose {
  return {
    scale: pose.scale * (from.scale / pose.scale) ** left,
    x: mix(pose.x, from.x, left),
    y: mix(pose.y, from.y, left),
    yaw: pose.yaw * (1 - left),
    pitch: pose.pitch * (1 - left),
    tilt: pose.tilt * (1 - left),
    lift: pose.lift * (1 - left),
  };
}

/** Bascule commune à l'appareil et à son écran : l'écran est exactement de face, donc son texte reste net. */
const TYPING_TILT = 0.36;

/** Le terminal dans l'écran : l'appareil se tourne vers la personne, clavier visible, pavé tactile en partie coupé. */
export function createTypingPose({ width, height }: Layout, { screen }: Framing): Pose {
  const scale = Math.min((width - 32) / 3.3, (height - 56) / (2 * screen.halfHeight + 1.12));
  return {
    ...{ scale, x: width / 2, y: 38 + screen.halfHeight * scale },
    ...{ yaw: 0, pitch: TYPING_TILT, tilt: TYPING_TILT, lift: 0 },
  };
}

/** De `from` à `to`, comme un déplacement de caméra : l'échelle est multipliée, le reste ajouté. */
export function blend(from: Pose, to: Pose, t: number): Pose {
  return {
    scale: from.scale * (to.scale / from.scale) ** t,
    x: mix(from.x, to.x, t),
    y: mix(from.y, to.y, t),
    yaw: mix(from.yaw, to.yaw, t),
    pitch: mix(from.pitch, to.pitch, t),
    tilt: mix(from.tilt, to.tilt, t),
    lift: mix(from.lift, to.lift, t),
  };
}

/** Partie de la bande de contenu visible sur l'écran : le nom d'abord, puis les rubriques. */
export function visibleRect({ width, screen, endY, slide, gap }: Layout, travel: number): Rect {
  return {
    x: (width - screen.width) / 2,
    y: endY - screen.height / 2 - (1 - smoothstep(...slide, travel)) * gap,
    width: screen.width,
    height: screen.height,
  };
}

/** De la bande de contenu (en pixels) vers la fenêtre, `top` étant le haut de la partie visible. */
export function screenProjection(layout: Layout, pose: Pose, top: number): Projection {
  const { fullScale, screen, width } = layout;
  const at = (px: number, py: number): Column => {
    let x = (px - width / 2) / fullScale;
    let y = (top + screen.height / 2 - py) / fullScale + screen.hinge;
    let z = 0;
    [y, z] = rotate(y, z, -pose.tilt);
    y -= screen.hinge;
    [z, x] = rotate(z, x, pose.yaw);
    [y, z] = rotate(y, z, pose.pitch);
    y += pose.lift;
    const w = 1 - z / CAMERA_DISTANCE;
    return [pose.x * w + x * pose.scale, pose.y * w - y * pose.scale, w];
  };
  const origin = at(0, 0);
  const minusOrigin = ([x, y, w]: Column): Column => [x - origin[0], y - origin[1], w - origin[2]];
  return [minusOrigin(at(1, 0)), minusOrigin(at(0, 1)), origin];
}

const rotate = (a: number, b: number, angle: number): [number, number] => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c * a - s * b, s * a + c * b];
};

export function project([a, b, o]: Projection, { x, y }: { x: number; y: number }) {
  const at = (i: 0 | 1 | 2) => a[i] * x + b[i] * y + o[i];
  return [at(0) / at(2), at(1) / at(2)] as const;
}

/** `down` : décalage ajouté vers le bas, en pixels de la fenêtre. */
export function toMatrix3d(projection: Projection, down = 0) {
  const [a, b, o] = projection.map(([x, y, w]) => [x, y + down * w, 0, w]);
  const values = [a, b, [0, 0, 1, 0], o].flat();
  return `matrix3d(${values.map((v) => v.toFixed(9)).join()})`;
}

export function toClipPath({ x, y, width, height }: Rect, radius: number) {
  const arc = (dx: number, dy: number) => `a${radius} ${radius} 0 0 1 ${dx} ${dy}`;
  const r = radius;
  return `path("M${x + r} ${y}H${x + width - r}${arc(r, r)}V${y + height - r}${arc(-r, r)}H${x + r}${arc(-r, -r)}V${y + r}${arc(r, -r)}z")`;
}
