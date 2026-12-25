// Shader de la maquette validée. Unités : pixels CSS, origine en haut à gauche du conteneur.

export const vertexShader = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

/** Fond satiné et quadrillage. Un rectangle est décrit par son centre et ses demi-dimensions. */
const ground = (calmCount: number) => `#version 300 es
precision highp float;
uniform vec2 res, org;            // taille du canvas et position dans le conteneur
uniform float dpr, open, lrad;    // open : 0 cases, 1 panneau
uniform float thick;              // lignes épaissies au-dessus de la page, là où l'image est vue réduite
uniform vec4 lens, calm[${calmCount}];  // verre actif ; zones de texte où le quadrillage s'efface
uniform vec3 hue;
out vec4 o;
float box(vec2 p, vec4 r, float k) {           // coins continus, plus doux qu'un arc de cercle
  vec2 q = abs(p - r.xy) - r.zw + k, m = max(q, 0.);
  return pow(pow(m.x, 2.5) + pow(m.y, 2.5), .4) + min(max(q.x, q.y), 0.) - k;
}
float height(vec2 u) {
  return .36 * sin(u.x * .8 + .7 * sin(u.y * .6 + .64) + .48) + .25 * sin(u.y * 1.15 - u.x * .55 + .9 * sin(u.x * .7 - .56)) + .05 * sin(u.x * 1.9 + u.y * 1.5 + .8);
}
vec3 ground(vec2 p, float soft) {
  vec2 u = p / 100.; const float E = .05;
  float h = height(u); vec2 g = vec2(height(u + vec2(E, 0.)) - h, height(u + vec2(0., E)) - h) / E;
  vec3 n = normalize(vec3(-g * .95, 1.));
  float key = dot(n, normalize(vec3(-.55, -.6, .62))), back = max(dot(n, normalize(vec3(.75, .55, .35))), 0.);
  float l = smoothstep(.0, 1., key);
  float near = exp(-max(box(p, lens, lrad), 0.) / 26.);   // la couleur n'existe que sous le verre actif
  vec3 c = mix(mix(vec3(.72, .745, .78), hue, near * (1. - .8 * open)), mix(vec3(.972, .976, .98), mix(vec3(1.), hue, .10), near), l);
  c += vec3(.05, .055, .06) * back * back;
  c += pow(max(dot(n, normalize(vec3(-.3, -.36, .9))), 0.), 46.) * .10;
  vec2 q = (p + g * 17.) / 30., a = abs(fract(q - .5) - .5) * 30.;
  float t = 1. + thick * clamp(-p.y / 100., 0., 1.);
  float ln = (1. - smoothstep(.15 * t, t + soft * 1.6, min(a.x, a.y))) / sqrt(t);
  float cd = 1e4; for (int i = 0; i < ${calmCount}; i++) cd = min(cd, length(max(abs(p - calm[i].xy) - calm[i].zw, 0.)));
  ln *= mix(.12, 1., smoothstep(0., 90., cd)) * mix(.20, .05, soft);
  return mix(c, c * vec3(.30, .40, .56), ln * (1. - .5 * open));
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
  float soft = mix(.8, mix(.6, 1., open), a) * (1. - x * .8), ca = mix(.05, .08, a);
  c = vec3(ground(b + g * k * ca, soft).r, ground(b, soft).g, ground(b - g * k * ca, soft).b);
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
