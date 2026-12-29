import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  GLSL3,
  Group,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  MeshPhysicalMaterial,
  type Object3D,
  type PerspectiveCamera,
  Quaternion,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { devices } from "../devices";
import { type Layout, mix, type Pose, smoothstep } from "../geometry";
import type { DeviceKind } from "../models";
import { createDock } from "./dock";
import { envelope, github, linkedin } from "./shapes";
import { createCamera, toneShader } from "./snapshot";
import { Spring } from "./spring";

// Les liens, en gouttes de verre : l'onde du nom atteint le bord de l'écran et en fait sortir une goutte de verre, qui se divise en quatre.
// Même verre que les cases et le menu : la couleur n'existe que sous la goutte visée. En entrant dans l'écran, elles
// se détachent de son bord et se rejoignent en bas de la fenêtre, où elles forment une barre (dock.ts).
// Sur iPhone, deux gouttes à cheval sur chaque bord, sous le nom.

const START = 1.38;
const SPLIT = 0.22;
/** Part du trajet où le HTML remplace la 3D. Avant, rien en HTML ne doit couvrir le canvas. */
export const HANDOFF = 0.05;
/** Angle de l'avatar : tourné vers l'écran du Mac, puis presque de face dans la barre. */
const FACE = -0.12;
const SETTLE = 1.5;
const LINKEDIN_BLUE = new Color("#0a66c2");
const tints = [
  [0.8, 0.83, 0.9],
  [0.7, 0.85, 1],
  [1, 0.85, 0.72],
  [1, 0.89, 0.62],
];

const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D behind, logos;
uniform vec2 size;              // fenêtre, en pixels CSS
uniform float ratio, merge;     // merge : distance à laquelle deux gouttes se touchent
uniform vec3 drops[4];          // centre et rayon, en pixels CSS
uniform vec4 glow;
uniform vec3 tints[4];
out vec4 color;
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float glass(vec2 p) {
  float d = 1e4;
  for (int i = 0; i < 4; i++) d = smin(d, length(p - drops[i].xy) - drops[i].z, merge);
  return d;
}
vec2 uv(vec2 p) { return vec2(p.x, size.y - p.y) / size; }
${toneShader}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
  float d = glass(p);
  vec3 around = texture(behind, uv(p)).rgb;
  float near = 1. - smoothstep(20., 46., d);
  around *= 1. - near * (.17 * exp(-max(glass(p - vec2(-3., 13.)), 0.) / 13.) + .09 * exp(-max(glass(p - vec2(0., 3.)), 0.) / 4.));
  if (d > 1.) { color = vec4(around, 1.); return; }

  vec2 g = vec2(glass(p + vec2(1., 0.)) - glass(p - vec2(1., 0.)), glass(p + vec2(0., 1.)) - glass(p - vec2(0., 1.)));
  g /= max(length(g), 1e-4);
  float r = 0., lit = 0.; vec3 tint = vec3(0.); vec2 middle = vec2(0.); float total = 0.;
  for (int i = 0; i < 4; i++) {
    float w = exp(-max(length(p - drops[i].xy) - drops[i].z, 0.) / 5.) + 1e-4;
    total += w; r += w * drops[i].z; lit += w * glow[i]; tint += w * tints[i]; middle += w * drops[i].xy;
  }
  r /= total; lit /= total; tint /= total; middle /= total;

  // Bord bombé sur un tiers du rayon : c'est lui qui courbe l'image, le milieu grossit à peine.
  float x = clamp(1. + d / (r * .52), 0., 1.), bend = pow(x, 2.4) * r * .85;
  vec2 b = mix(p, middle, .08) - g * bend;
  vec3 c = textureLod(behind, uv(b), .9 + log2(ratio) + 1.2 * (1. - x)).rgb;
  c = mix(c, vec3(1.), .66 * (1. - .82 * x));
  c *= mix(vec3(1.), tint, lit * (.55 + .45 * x));
  c *= 1. - .30 * textureLod(logos, uv(p - vec2(-1.5, 5.) * r / 40.), 2.6 + log2(ratio)).a;

  float f = dot(g, normalize(vec2(-.6, -.8)));
  c *= 1. - pow(x, 3.) * (.10 + .20 * max(-f, 0.));
  c += pow(x, 6.) * .34 * pow(max(-f, 0.), 3.);                                    // lumière concentrée en bas
  vec4 logo = texture(logos, uv(p));
  if (logo.a > .002) c = mix(c, srgb(neutral(max(logo.rgb, 0.) / logo.a)), min(logo.a, 1.));
  c += .55 * smoothstep(.62, .80, x) * (1. - smoothstep(.80, .97, x)) * pow(max(f, 0.), 5.);  // reflet de la boîte à lumière
  float rim = smoothstep(1.8, .2, abs(d + 1.));
  c = mix(c, vec3(1.), rim * (.34 + .62 * pow(abs(f), 1.6)));
  color = vec4(mix(c, around * .9, clamp(d + .5, 0., 1.)), 1.);
}`;

const clamp = (x: number) => Math.min(Math.max(x, 0), 1);

type Frame = {
  layout: Layout;
  pose: Pose;
  camera: PerspectiveCamera;
  travel: number;
  /** Secondes depuis le début de l'arrivée, sans plafond. */
  seconds: number;
  /** Millisecondes depuis l'image précédente. */
  elapsed: number;
  reduced: boolean;
};

/** `element` : les liens HTML (Links.tsx). `avatar` : la dernière goutte. */
export function createDrops(
  kind: DeviceKind,
  gl: WebGLRenderer,
  invalidate: () => void,
  element: HTMLElement,
  avatar: Object3D,
) {
  const phone = kind === "phone";
  const { screen } = devices[kind];
  const links = [...element.querySelectorAll("a")];
  const pressed = links.map(() => false);
  const isActive = (i: number) => links[i].dataset.active === "true";

  // Les logos ont leur propre scène : le verre les dessine lui-même, nets, au-dessus de ce qu'il déforme.
  const logoScene = new Scene();
  const light = new DirectionalLight(0xffffff, 1.1);
  light.position.set(-3, 6, 5);
  const rig = new Group();
  rig.matrixAutoUpdate = false;
  logoScene.add(light, rig);
  const paint = (color: string, options = {}) =>
    new MeshPhysicalMaterial({ color: new Color(color), roughness: 0.4, ...options });
  const ink = paint("#0e1013");
  const linkedinInk = paint("#0e1013");
  const black = new Color("#0e1013");
  const shapes = [
    new Mesh(github(0.09, 0.008).scale(1.2, 1.2, 1.2), ink),
    new Mesh(linkedin(0.09, 0.008).scale(1.02, 1.02, 1.02), linkedinInk),
    new Mesh(envelope(0.1, 0.014).scale(0.86, 0.86, 0.86), ink),
    avatar,
  ];
  // Assez grand pour lire le visage : la goutte coupe les épaules.
  shapes[3].scale.setScalar(1.16);
  shapes[3].position.y = 0.1;
  const homeFace = phone ? 0 : 0.3;

  const object = new Group();
  const dock = createDock(element, phone);
  const photograph = createCamera([light], 1 / 0.92);
  let photographed = false;
  const items = shapes.map((shape) => {
    const logo = new Group().add(shape);
    rig.add(logo);
    return {
      logo,
      active: new Spring(260, 19),
      press: new Spring(420, 24),
    };
  });

  const target = {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  };
  const behind = new WebGLRenderTarget(4, 4, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    depthBuffer: false,
  });
  const logos = new WebGLRenderTarget(4, 4, { ...target, samples: 4 });
  const circles = items.map(() => new Vector3(-1e4, 0, 1));
  const uniforms = {
    behind: { value: behind.texture },
    logos: { value: logos.texture },
    size: { value: new Vector2() },
    ratio: { value: 1 },
    merge: { value: 1 },
    drops: { value: circles },
    glow: { value: new Vector4() },
    tints: { value: tints.map((tint) => new Vector3(...tint)) },
  };
  const quad = new Mesh(
    new BufferGeometry().setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    ),
    new RawShaderMaterial({
      ...{ glslVersion: GLSL3, depthTest: false, depthWrite: false, uniforms, fragmentShader },
      vertexShader: "in vec3 position; void main() { gl_Position = vec4(position, 1.); }",
    }),
  );
  quad.frustumCulled = false;
  const glassScene = new Scene().add(quad);
  const buffer = new Vector2();
  const point = new Vector3();
  const front = new Quaternion();
  let present = 0;

  const environment = () => {
    let root = object as Group["parent"];
    while (root?.parent) root = root.parent;
    return (root as Scene).environment;
  };
  /** Une fois, avant l'arrivée : la barre n'aura plus besoin de la 3D. */
  const photographAll = () => {
    if (photographed) return;
    photographed = true;
    const canvases = element.querySelectorAll<HTMLCanvasElement>("canvas[data-icon]");
    shapes[3].rotation.y = FACE;
    shapes.forEach((shape, i) => {
      photograph(gl, environment(), shape, canvases[i]);
    });
    linkedinInk.color.copy(LINKEDIN_BLUE);
    photograph(
      gl,
      environment(),
      shapes[1],
      element.querySelector("canvas[data-blue]") as HTMLCanvasElement,
    );
    linkedinInk.color.copy(black);
  };

  return {
    /** Suit l'appareil : origine au centre de son écran. */
    object,
    /** Écoute les liens. Rend de quoi tout arrêter. */
    start() {
      const listening = new AbortController();
      const { signal } = listening;
      links.forEach((link, i) => {
        const activate = (on: boolean) => {
          link.dataset.active = String(on);
          invalidate();
        };
        const press = (on: boolean) => {
          pressed[i] = on;
          invalidate();
        };
        link.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && activate(true), {
          signal,
        });
        link.addEventListener("focus", () => link.matches(":focus-visible") && activate(true), {
          signal,
        });
        link.addEventListener("blur", () => activate(false), { signal });
        link.addEventListener(
          "pointerleave",
          () => {
            activate(false);
            press(false);
          },
          { signal },
        );
        link.addEventListener("pointerdown", () => press(true), { signal });
        for (const type of ["pointerup", "pointercancel"])
          link.addEventListener(type, () => press(false), { signal });
      });
      return () => {
        listening.abort();
        behind.dispose();
        logos.dispose();
      };
    },
    /** Avant chaque dessin ; `null` une fois entré dans la page. Rend vrai tant que quelque chose bouge. */
    update(frame: Frame | null) {
      photographAll();
      if (!frame) {
        dock.settle();
        present = 0;
        return false;
      }
      const { layout, pose, camera, seconds, elapsed, reduced, travel } = frame;
      const px = 1 / layout.restScale;
      const radius = phone ? 28 * px : 0.2;
      const t = reduced ? 9 : seconds - START;
      const s = Math.max(t - SPLIT, 0);
      const split =
        s > SETTLE ? 1 : 1 - Math.exp(-6.5 * s) * (Math.cos(9 * s) + (6.5 / 9) * Math.sin(9 * s));
      const out = 1 - (1 - clamp(t / 0.34)) ** 3;
      let busy = t < SETTLE + SPLIT;
      // Dès le premier geste, les gouttes en HTML prennent le relais au même endroit, par-dessus la page.
      present = travel < HANDOFF ? out : 0;

      object.updateWorldMatrix(true, false);
      rig.matrix.copy(object.matrixWorld);
      rig.matrixWorldNeedsUpdate = true;
      // Chaque logo se met de face, comme sa photo dans la barre, avant de lui céder la place.
      const turn = smoothstep(0, HANDOFF * 0.6, travel);
      front.setFromRotationMatrix(object.matrixWorld).invert().multiply(camera.quaternion);
      shapes[3].rotation.y = mix(homeFace, FACE, turn);
      const edge = screen.halfWidth + (phone ? 0.034 : 0.045);

      items.forEach(({ logo, active, press }, i) => {
        let side = -1;
        let middle = 0.04;
        let offset = (1.5 - i) * 0.475;
        let rest = edge + radius * 0.22;
        if (phone) {
          // GitHub et l'avatar en haut : celles du bas glissent vers le milieu de la barre sans croiser personne.
          side = i < 2 ? -1 : 1;
          middle = -screen.halfHeight + 74 * px;
          offset = (i % 3 ? -31 : 31) * px;
          rest = edge - radius * 0.62;
        }
        logo.position.set(
          side * mix(edge - radius * 1.6, rest, out),
          middle + offset * split,
          0.1 + 0.1 * active.value,
        );

        const hovered = reduced ? 0 : Number(isActive(i));
        if (active.step(hovered, elapsed, reduced)) busy = true;
        if (press.step(reduced ? 0 : Number(pressed[i]), elapsed, reduced)) busy = true;
        const lit = reduced ? Number(isActive(i)) : clamp(active.value);
        uniforms.glow.value.setComponent(i, lit);
        if (i === 1) linkedinInk.color.lerpColors(black, LINKEDIN_BLUE, lit);

        const swell = 1 + 0.13 * active.value - 0.1 * press.value;
        const shown = smoothstep(0.45, 0.95, split);
        logo.visible = shown > 0.01;
        logo.scale.setScalar(Math.max(radius * 0.92 * shown * swell, 1e-4));
        // Au repos, dans le plan de l'écran ; visé, il se tourne vers toi.
        const facing = phone ? 0 : active.value;
        logo.rotation.set(-0.06 * facing, (phone ? 0.22 : 0.3) * active.value, 0);
        logo.quaternion.slerp(front, turn);

        point.copy(logo.position);
        point.applyMatrix4(object.matrixWorld);
        const depth = 11 / (11 - point.z);
        point.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
        circles[i].set(
          ((point.x + 1) / 2) * layout.width,
          ((1 - point.y) / 2) * layout.height,
          Math.max(radius * pose.scale * depth * out * swell * mix(1.2, 1, clamp(split)), 0.01),
        );
      });
      uniforms.merge.value = Math.max(
        radius * pose.scale * mix(1.5, 0.2, clamp(split)) * clamp(out * 2),
        1,
      );

      dock.move(circles, travel / HANDOFF, clamp((t - 0.5) / 0.3), travel, layout.width);
      return busy;
    },

    /** Par-dessus l'image, que `backdrop` redessine. */
    draw(backdrop: Scene, camera: PerspectiveCamera) {
      if (!present) return;
      gl.getDrawingBufferSize(buffer);
      if (behind.width !== buffer.x || behind.height !== buffer.y) {
        behind.setSize(buffer.x, buffer.y);
        logos.setSize(buffer.x, buffer.y);
      }
      const ratio = gl.getPixelRatio();
      uniforms.ratio.value = ratio;
      uniforms.size.value.set(buffer.x / ratio, buffer.y / ratio);
      logoScene.environment = environment();

      gl.setRenderTarget(behind);
      gl.render(backdrop, camera);
      gl.setRenderTarget(logos);
      gl.render(logoScene, camera);
      gl.setRenderTarget(null);

      // Seulement autour des gouttes.
      const margin = 48 + uniforms.merge.value * 0.8;
      const left = Math.min(...circles.map((c) => c.x - c.z)) - margin;
      const right = Math.max(...circles.map((c) => c.x + c.z)) + margin;
      const top = Math.min(...circles.map((c) => c.y - c.z)) - margin;
      const bottom = Math.max(...circles.map((c) => c.y + c.z)) + margin;
      const { autoClear } = gl;
      gl.autoClear = false;
      gl.setScissorTest(true);
      gl.setScissor(
        Math.max(left, 0),
        Math.max(uniforms.size.value.y - bottom, 0),
        right - Math.max(left, 0),
        bottom - top,
      );
      gl.render(glassScene, camera);
      gl.setScissorTest(false);
      gl.autoClear = autoClear;
    },
  };
}
