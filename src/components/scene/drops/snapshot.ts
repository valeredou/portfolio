import {
  HalfFloatType,
  Mesh,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  Scene,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

const SIZE = 192;

/** Conversion des tons, la même que dans studio.ts. */
export const toneShader = /* glsl */ `
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04;
  c -= o;
  float p = max(c.r, max(c.g, c.b));
  if (p < .76) return c;
  float n = 1. - .0576 / (p - .52);
  c *= n / p;
  return mix(c, vec3(n), 1. - 1. / (.15 * (p - n) + 1.));
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); }`;

/** Photographie des objets 3D de face, dans des canvas : la barre en HTML les montre sans redessiner de 3D. */
export function createCamera(lights: Object3D[], reach: number) {
  const linear = new WebGLRenderTarget(SIZE, SIZE, { type: HalfFloatType, samples: 4 });
  const display = new WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false });
  const camera = new OrthographicCamera(-reach, reach, reach, -reach, 0, 10);
  camera.position.z = 5;
  const quad = new Mesh(
    new PlaneGeometry(2, 2),
    new RawShaderMaterial({
      uniforms: { image: { value: linear.texture } },
      vertexShader:
        "attribute vec3 position; varying vec2 p; void main() { p = position.xy * .5 + .5; gl_Position = vec4(position, 1.); }",
      fragmentShader: `precision highp float; varying vec2 p; uniform sampler2D image; ${toneShader}
void main() { vec4 c = texture2D(image, p); gl_FragColor = c.a > .002 ? vec4(srgb(neutral(max(c.rgb, 0.) / c.a)), c.a) : vec4(0.); }`,
      depthTest: false,
      transparent: false,
    }),
  );
  quad.frustumCulled = false;
  const screen = new Scene().add(quad);

  return (
    gl: WebGLRenderer,
    environment: Texture | null,
    object: Object3D,
    canvas: HTMLCanvasElement,
  ) => {
    const home = object.parent;
    const scene = new Scene().add(...lights.map((light) => light.clone()), object);
    scene.environment = environment;
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(linear);
    gl.render(scene, camera);
    gl.setRenderTarget(display);
    gl.render(screen, camera);
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    gl.readRenderTargetPixels(display, 0, 0, SIZE, SIZE, pixels);
    gl.setRenderTarget(null);
    home?.add(object);

    canvas.width = canvas.height = SIZE;
    const image = new ImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      image.data.set(
        pixels.subarray((SIZE - 1 - y) * SIZE * 4, (SIZE - y) * SIZE * 4),
        y * SIZE * 4,
      );
    }
    canvas.getContext("2d")?.putImageData(image, 0, 0);
  };
}
