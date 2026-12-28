import { Mesh, ShaderMaterial, Shape, ShapeGeometry, Vector2, Vector3 } from "three";
import { dotShader } from "../glass/shader";
import type { ScreenSize } from "./geometry";

const vertexShader = /* glsl */ `
varying vec2 at;
void main() {
  at = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const fragmentShader = /* glsl */ `
uniform vec3 strip;        // centre de l'écran dans la bande de contenu, puis pixels par unité
uniform vec2 size, calm;   // demi-tailles de l'écran et de la zone du nom, en pixels
uniform float thick, time;
uniform vec3 notch;        // demi-largeur, bas et rayon, en pixels depuis le milieu de l'écran
varying vec2 at;
${dotShader}
void main() {
  vec2 q = vec2(at.x, -at.y) * strip.z;
  vec2 reach = max(abs(q) - calm * .4, 0.) * sign(q);
  // L'onde part de sous le nom et s'éloigne en s'arrondissant.
  float d = length(reach), unit = length(size), w = (d - time * unit * 1.1) / (unit * .085);
  float force = exp(-w * w * .5) * exp(-1.9 * time) * smoothstep(0., .06, time);
  float wave = cos(w * 1.9) * force;
  vec2 p = strip.xy + q - reach / max(d, 1.) * wave * 9.;
  float cd = length(max(abs(q) - calm, 0.));
  vec3 c = dotted(length((fract(p / 22.) - .5) * 22.), thick * (1. + .8 * max(wave, 0.)), 0., cd);
  c *= 1. - .05 * sin(w * 1.9) * force;
  // studio.ts assombrit les clairs en rendant les tons : on part de la valeur qui donne la bonne couleur.
  c = pow((c + .055) / 1.055, vec3(2.4));
  float m = min(max(c.r, max(c.g, c.b)), .98);
  if (m > .76) c *= (.0576 / (1. - m) + .52) / m;
  vec2 n = vec2(abs(q.x) - notch.x, q.y - notch.y) + notch.z;
  float outside = length(max(n, 0.)) + min(max(n.x, n.y), 0.) - notch.z;
  gl_FragColor = vec4((c + .04) * clamp(outside / fwidth(outside) + .5, 0., 1.), 1.);
}`;

/** Écran de l'appareil : les points de la page, et l'onde qui part du nom quand il se pose. */
export function createScreen({ halfWidth: w, halfHeight: h, cornerRadius: r }: ScreenSize) {
  const shape = new Shape()
    .absarc(w - r, h - r, r, 0, Math.PI / 2)
    .absarc(r - w, h - r, r, Math.PI / 2, Math.PI)
    .absarc(r - w, r - h, r, Math.PI, 1.5 * Math.PI)
    .absarc(w - r, r - h, r, 1.5 * Math.PI, 2 * Math.PI);
  const material = new ShaderMaterial({
    uniforms: {
      strip: { value: new Vector3() },
      size: { value: new Vector2() },
      calm: { value: new Vector2() },
      notch: { value: new Vector3() },
      thick: { value: 1 },
      time: { value: 0 },
    },
    vertexShader,
    fragmentShader,
  });
  const screen = new Mesh(new ShapeGeometry(shape), material);
  // Juste devant la dalle du modèle, qu'une découpe pour la caméra laisse incomplète.
  screen.position.z = 0.004;
  return screen;
}
