import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RawShaderMaterial,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

// Reflets bornés : les bords restent nets après l'anticrénelage.
ShaderChunk.opaque_fragment += "\n gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(1.6));";

/** Éclairage de studio photo : pièce grise, boîte à lumière au-dessus, bandeaux sur les côtés, panneau de face. */
export function createStudio(renderer: WebGLRenderer) {
  const scene = new Scene();
  const room = new ShaderMaterial({
    side: BackSide,
    vertexShader:
      "varying vec3 p; void main() { p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader:
      "varying vec3 p; void main() { gl_FragColor = vec4(mix(vec3(.10, .11, .13), vec3(.62, .65, .70), smoothstep(-.6, .7, p.y)), 1.); }",
  });
  scene.add(new Mesh(new SphereGeometry(20, 32, 16), room));

  const panels = [
    { light: 7, size: [12, 7], position: [0, 11, 2] },
    { light: 9, size: [2.4, 12], position: [-11, 3, 3] },
    { light: 5, size: [2, 10], position: [12, 2, 1] },
    { light: 1.6, size: [12, 5], position: [0, 5, 14] },
    { light: 2.4, size: [14, 2], position: [0, 2, -13] },
  ] as const;
  for (const { light, size, position } of panels) {
    const color = new Color(light, light, light * 1.02);
    const panel = new Mesh(
      new PlaneGeometry(size[0], size[1]),
      new MeshBasicMaterial({ color, side: DoubleSide }),
    );
    panel.position.fromArray(position);
    panel.lookAt(0, 0, 0);
    scene.add(panel);
  }

  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, 0.015, 0.1, 60);
  generator.dispose();
  return texture;
}

const backdropShader = /* glsl */ `
precision highp float;
uniform sampler2D device;
uniform vec2 size;
uniform float ratio;
out vec4 color;

float height(vec2 u) {
  return .36 * sin(u.x * .8 + .7 * sin(u.y * .6 + .64) + .48) + .25 * sin(u.y * 1.15 - u.x * .55 + .9 * sin(u.x * .7 - .56)) + .05 * sin(u.x * 1.9 + u.y * 1.5 + .8);
}
vec3 satin(vec2 p) {
  vec2 u = p / 100.;
  const float E = .05;
  float h = height(u);
  vec2 g = vec2(height(u + vec2(E, 0.)) - h, height(u + vec2(0., E)) - h) / E;
  vec3 n = normalize(vec3(-g * .95, 1.));
  float key = dot(n, normalize(vec3(-.55, -.6, .62)));
  float back = max(dot(n, normalize(vec3(.75, .55, .35))), 0.);
  vec3 c = mix(vec3(.72, .745, .78), vec3(.972, .976, .98), smoothstep(0., 1., key));
  c += vec3(.05, .055, .06) * back * back;
  c += pow(max(dot(n, normalize(vec3(-.3, -.36, .9))), 0.), 46.) * .10;
  return c * vec3(.925, .935, .95);
}
// Rendu des tons « neutre » (Khronos), puis conversion en sRGB.
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04;
  c -= o;
  float p = max(c.r, max(c.g, c.b));
  const float s = .76;
  if (p < s) return c;
  float d = 1. - s, n = 1. - d * d / (p + d - s);
  c *= n / p;
  return mix(c, vec3(n), 1. - 1. / (.15 * (p - n) + 1.));
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * ratio - gl_FragCoord.y) / ratio;
  vec2 u = gl_FragCoord.xy / (size * ratio);
  vec3 c = satin(p);
  float shadow = 0.;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .785;
    shadow += textureLod(device, u + (vec2(-6., 26.) + 15. * vec2(cos(a), sin(a))) / size, 4.4 + log2(ratio)).a;
  }
  c *= 1. - vec3(.34, .31, .27) * shadow / 8.;
  vec4 d = texture(device, u);
  if (d.a > .002) c = mix(c, srgb(neutral(max(d.rgb, 0.) / d.a)), min(d.a, 1.));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  color = vec4(c + grain / 255., 1.);
}`;

/** Fond satiné et ombre portée : l'appareil est dessiné dans `target`, puis posé dessus en plein écran. */
export function createBackdrop() {
  const target = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      device: { value: target.texture },
      size: { value: new Vector2() },
      ratio: { value: 1 },
    },
    vertexShader: "in vec3 position; void main() { gl_Position = vec4(position, 1.); }",
    fragmentShader: backdropShader,
  });
  const triangle = new BufferGeometry().setAttribute(
    "position",
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  const quad = new Mesh(triangle, material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  return { scene, target, uniforms: material.uniforms };
}
