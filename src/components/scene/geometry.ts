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
  /** Inclinaison de l'écran avant l'arrivée. */
  startTilt: number;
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
  /** Pixels par unité : au repos, puis à la fin du trajet. */
  restScale: number;
  fullScale: number;
  /** Centre du nom dans la bande de contenu qui défile sur l'écran. */
  name: { x: number; y: number; fontSize: number };
  /** Le nom à plat, à la place que lui donne le CSS. */
  flatName: Projection;
  at: { x: number; y: number };
};

type Rect = { x: number; y: number; width: number; height: number };

/** Transformation projective : trois colonnes [x, y, w]. */
type Column = [number, number, number];
export type Projection = [Column, Column, Column];

export const CAMERA_DISTANCE = 11;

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
  const stripName = {
    x: width / 2,
    y: endY - screen.height,
    fontSize: name.fontSize / shrink,
  };
  const layout: Layout = {
    width,
    height,
    screen,
    endY,
    slide,
    restScale,
    fullScale,
    name: stripName,
    flatName: [
      [shrink, 0, 0],
      [0, shrink, 0],
      [name.x - stripName.x * shrink, name.y - stripName.y * shrink, 1],
    ],
    at: { x: width / 2, y: 0 },
  };
  // L'appareil se place autour du nom déjà affiché : sa hauteur est celle qui fait coïncider les deux.
  const atRest = screenProjection(
    layout,
    createPose(layout, framing, 0, 1),
    visibleRect(layout, 0).y,
  );
  const [, y] = project(atRest, layout.name);
  layout.at.y = name.y - y;
  return layout;
}

/** `travel` : trajet du défilement, de 0 à 1. `arrival` : ouverture du MacBook ou rotation de l'iPhone. */
export function createPose(
  layout: Layout,
  framing: Framing,
  travel: number,
  arrival: number,
): Pose {
  const { rest } = framing;
  const facing = 1 - smoothstep(0, 0.42, travel);
  const zoom = smoothstep(...framing.zoom, travel);
  return {
    scale: layout.restScale * (layout.fullScale / layout.restScale) ** zoom,
    x: mix(layout.at.x, layout.width / 2, zoom),
    y: mix(layout.at.y, layout.endY, zoom),
    yaw: rest.yaw * facing,
    pitch: rest.pitch * facing,
    tilt: mix(framing.startTilt, rest.tilt * facing, arrival),
    lift: rest.lift * facing,
  };
}

/** Partie de la bande de contenu visible sur l'écran : le nom d'abord, puis les rubriques. */
export function visibleRect({ width, screen, endY, slide }: Layout, travel: number): Rect {
  return {
    x: (width - screen.width) / 2,
    y: endY - screen.height / 2 - (1 - smoothstep(...slide, travel)) * screen.height,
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

/** Passage progressif de `from` à `to`, `t` allant de 0 à 1. */
export function between(from: Projection, to: Projection, t: number): Projection {
  const column = (i: 0 | 1 | 2): Column => {
    const at = (j: 0 | 1 | 2) => mix(from[i][j] / from[2][2], to[i][j] / to[2][2], t);
    return [at(0), at(1), at(2)];
  };
  return [column(0), column(1), column(2)];
}

/** Vrai si l'écran montre sa face, faux s'il est vu de dos (capot encore fermé). */
export const isFacing = ([a, b, o]: Projection) =>
  a[0] * (b[1] * o[2] - b[2] * o[1]) -
    b[0] * (a[1] * o[2] - a[2] * o[1]) +
    o[0] * (a[1] * b[2] - a[2] * b[1]) >
  0;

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
