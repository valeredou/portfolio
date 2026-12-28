// Shader de la maquette validée. Unités : pixels CSS, origine en haut à gauche du conteneur.

export const vertexShader = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

/** Un point du fond : `d` distance à son centre, `t` rayon, `soft` flou, `cd` distance au texte le plus proche. */
export const dotShader = `
vec3 dotted(float d, float t, float soft, float cd) {
  float dt = 1. - smoothstep(t - soft * .3, 1.75 * t + soft * 1.1, d);
  dt *= mix(.10, .85, smoothstep(0., 90., cd)) * mix(1., .35, soft);
  return mix(vec3(.961, .961, .969), vec3(.56, .59, .65), dt);
}`;

/** Fond clair à points. Un rectangle est décrit par son centre et ses demi-dimensions. */
const ground = (calmCount: number) => `#version 300 es
precision highp float;
uniform vec2 res, org;            // taille du canvas et position dans le conteneur
uniform float dpr, open, lrad;    // open : 0 cases, 1 panneau
uniform float thick;              // points grossis au-dessus de la page, là où l'image est vue réduite
uniform vec4 lens, calm[${calmCount}];  // verre actif ; zones de texte où les points s'effacent
uniform vec3 hue;
out vec4 o;
float box(vec2 p, vec4 r, float k) {           // coins continus, plus doux qu'un arc de cercle
  vec2 q = abs(p - r.xy) - r.zw + k, m = max(q, 0.);
  return pow(pow(m.x, 2.5) + pow(m.y, 2.5), .4) + min(max(q.x, q.y), 0.) - k;
}
${dotShader}
vec3 ground(vec2 p, float soft) {
  float near = exp(-max(box(p, lens, lrad), 0.) / 26.) * (1. - .8 * open);   // la couleur n'existe que sous le verre actif
  float cd = 1e4; for (int i = 0; i < ${calmCount}; i++) cd = min(cd, length(max(abs(p - calm[i].xy) - calm[i].zw, 0.)));
  float t = 1. + thick * clamp(-p.y / 100., 0., 1.);
  return dotted(length((fract(p / 22.) - .5) * 22.), t, soft, cd) * mix(vec3(1.), hue, near * .34);
}`;

export const fragmentShader = (paneCount: number, calmCount: number) => `${ground(calmCount)}
uniform float solid, flow;        // solid : 1 rend le verre opaque ; flow : vitesse du verre actif
uniform vec4 panes[${paneCount}]; uniform float radii[${paneCount}];
float off = 0.;
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float glass(vec2 p) {
  float d = 1e4; for (int i = 0; i < ${paneCount}; i++) d = min(d, box(p, panes[i], radii[i]));
  return smin(d + off, box(p, lens, lrad), 6. + 16. * flow);
}
vec3 scene(vec2 p) {
  float d = glass(p); vec3 c;
  if (d > 1.) {
    c = ground(p, 0.);
    c *= 1. - mix(.13, .16, open) * exp(-max(glass(p - vec2(0., 12.)), 0.) / mix(20., 34., open)) - .07 * exp(-max(glass(p - vec2(0., 3.)), 0.) / 4.);
    return c;
  }
  vec2 g = vec2(glass(p + vec2(1., 0.)) - glass(p - vec2(1., 0.)), glass(p + vec2(0., 1.)) - glass(p - vec2(0., 1.)));
  g /= max(length(g), 1e-4);
  float a = 1. - smoothstep(-6., 10., box(p, lens, lrad));
  float x = clamp(1. + d / mix(16., 26., a), 0., 1.), k = pow(x, 2.6) * mix(18., 40., a);
  vec2 b = mix(p, lens.xy + (p - lens.xy) * .94, a) - g * k;
  float corner = x * min(abs(g.x), abs(g.y));   // un point y serait étiré en arc : il s'efface
  c = ground(b, mix(.8, mix(.6, 1., open), a) + corner);
  c = mix(c, vec3(1.), max(mix(.50, mix(.30, .78, open), a) * (1. - .6 * x * x), solid));
  float f = dot(g, normalize(vec2(-.6, -.8)));
  c += pow(x, 5.) * (.08 + .12 * max(f, 0.)) - pow(x, 3.) * .10 * max(-f, 0.);
  float rim = smoothstep(1.7, .2, abs(d + .9));
  c = mix(c, vec3(1.), rim * (.30 + .65 * pow(abs(f), 1.6)));
  if (d > 0.) c = mix(c, ground(p, 0.) * .87, d);
  return c;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / dpr + org; vec3 c = vec3(0.);
  if (open < .999) c += scene(p) * (1. - open);
  if (open > .001) { off = 1e4; c += scene(p) * open; }
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  o = vec4(c, 1.);
}`;
