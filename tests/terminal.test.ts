import { readFile } from "node:fs/promises";
import { BufferAttribute, BufferGeometry } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { expect, test } from "vitest";
import { numberKeys } from "@/components/scene/keyboard/keyboard";
import {
  codes,
  createDouble,
  D,
  DOUBLE_CLICKED,
  DOUBLE_TYPED,
  keyFor,
  written,
} from "@/components/scene/keyboard/keys";
import { complete, type Part, run } from "@/components/terminal/commands";
import { locales } from "@/content";

/** Le maillage des touches, lu dans le vrai fichier. */
async function keycaps() {
  const file = await readFile("public/models/macbook.glb");
  const size = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString("utf8", 20, 20 + size));
  await MeshoptDecoder.ready;
  const read = (accessor: number) => {
    const { bufferView, byteOffset, count } = gltf.accessors[accessor];
    const { byteStride, extensions } = gltf.bufferViews[bufferView];
    const packed = extensions.EXT_meshopt_compression;
    const start = 28 + size + (packed.byteOffset ?? 0);
    const out = new Uint8Array(packed.count * packed.byteStride);
    MeshoptDecoder.decodeGltfBuffer(
      ...([out, packed.count, packed.byteStride] as const),
      ...([file.subarray(start, start + packed.byteLength), packed.mode, packed.filter] as const),
    );
    return { data: out.buffer, offset: byteOffset, count, stride: byteStride };
  };
  const material = gltf.materials.findIndex(({ name }: { name: string }) => name === "Keycap");
  const [primitive] = gltf.meshes
    .flatMap(({ primitives }: { primitives: { material: number }[] }) => primitives)
    .filter((p: { material: number }) => p.material === material);
  const { data, offset, count, stride } = read(primitive.attributes.POSITION);
  const from = new Int16Array(data);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < positions.length; i++) {
    positions[i] = from[(offset + Math.floor(i / 3) * stride) / 2 + (i % 3)] / 32767;
  }
  const index = read(primitive.indices);
  return new BufferGeometry()
    .setAttribute("position", new BufferAttribute(positions, 3))
    .setIndex(new BufferAttribute(new Uint16Array(index.data, index.offset, index.count), 1));
}

test("les touches du modèle sont numérotées dans l'ordre du clavier américain", async () => {
  const geometry = await keycaps();
  const boxes = numberKeys(geometry);
  expect(boxes).toHaveLength(78);
  const box = (code: string) => boxes[codes.indexOf(code)];
  const width = (code: string) => box(code).right - box(code).left;
  expect(Math.max(...codes.map(width))).toBe(width("Space"));
  expect(box("KeyD").left).toBeGreaterThan(box("KeyS").right);
  expect(box("KeyD").front).toBeLessThan(box("KeyX").back);
  expect(box("ArrowUp").front).toBeLessThan(box("ArrowDown").back);
  const { array } = geometry.getAttribute("press_key");
  expect(new Set(array).size).toBe(78);
});

test("la touche qui porte la lettre s'enfonce, même sur un clavier AZERTY", () => {
  const code = (key: string, place: string) => codes[keyFor({ key, code: place })];
  expect(code("a", "KeyQ")).toBe("KeyA");
  expect(code("D", "KeyD")).toBe("KeyD");
  expect(code("é", "Digit2")).toBe("Digit2");
  expect(code("в", "KeyD")).toBe("KeyD");
  expect(code("Enter", "Enter")).toBe("Enter");
  expect(keyFor({ key: "F13", code: "F13" })).toBe(-1);
  expect(["KeyD", "Space", "Enter", "ShiftLeft"].map((c) => written(codes.indexOf(c)))).toEqual([
    ...["d", " ", "Enter", ""],
  ]);
});

test("« dd » : deux « d » de suite, assez proches", () => {
  const hits = (presses: [number, number][], delay: number) => {
    const double = createDouble();
    return presses.filter(([index, now]) => double(index, now, delay)).length;
  };
  expect(
    hits(
      [
        [D, 0],
        [D, 300],
      ],
      DOUBLE_TYPED,
    ),
  ).toBe(1);
  expect(
    hits(
      [
        [D, 0],
        [D, 301],
      ],
      DOUBLE_TYPED,
    ),
  ).toBe(0);
  expect(
    hits(
      [
        [D, 0],
        [D, 450],
      ],
      DOUBLE_CLICKED,
    ),
  ).toBe(1);
  expect(
    hits(
      [
        [D, 0],
        [D + 1, 50],
        [D, 100],
      ],
      DOUBLE_TYPED,
    ),
  ).toBe(0);
  expect(
    hits(
      [
        [D, 0],
        [D, 100],
        [D, 200],
      ],
      DOUBLE_TYPED,
    ),
  ).toBe(1);
});

test.each(locales)("les commandes répondent en %s avec le contenu du site", (lang) => {
  const say = (input: string) => JSON.stringify(run(input, lang).lines);
  expect(say("help")).toContain("whoami");
  expect(say("whoami")).toContain("Valère Douillé");
  expect(say("ls")).toContain("open stamina");
  expect(say("contact")).toContain("contact@valeredouille.com");
  expect(run(" OPEN  Mobility Business ", lang).project).toMatch(/\/mobility-business$/);
  expect(run("open nope", lang).project).toBeUndefined();
  expect(run("cv", lang).file).toMatch(/\.pdf$/);
  expect(run("exit", lang).effect).toBe("exit");
  expect(run("", lang)).toEqual({ lines: [] });
  expect(say("whoiam")).toContain('"command":"whoami"');
  expect(say("constructor")).toContain('"command":"help"');
});

test("Tab complète jusqu'où les choix s'accordent, sans rien inventer", () => {
  expect(complete("w")).toBe("w");
  expect(complete("wh")).toBe("whoami");
  expect(complete("c")).toBe("c");
  expect(complete("op")).toBe("open ");
  expect(complete("open st")).toBe("open stamina");
  expect(complete("zzz")).toBe("zzz");
  expect(complete("")).toBe("");
});

test.each(locales)("wk update et run marathon échouent en %s, comme prévu", (lang) => {
  /** Joue la commande jusqu'au bout. */
  const play = (input: string) => {
    let shown: Part[] = [];
    for (const { drop = 0, lines } of run(input, lang).steps ?? []) {
      shown = [...shown.slice(0, shown.length - drop), ...lines.flat()];
      // Deux lignes identiques auraient la même clé React.
      expect(new Set(shown.map((part) => JSON.stringify(part))).size).toBe(shown.length);
      for (const part of shown) {
        if (typeof part === "string" || !("art" in part) || /^\[|0x/.test(part.art)) continue;
        expect(Math.max(...part.art.split("\n").map((row) => row.length))).toBeLessThanOrEqual(32);
      }
    }
    return shown;
  };
  const update = play("wk update");
  expect(JSON.stringify(update)).toMatch(
    /graph-gateway:\d+ pid 4402.*graph-gateway\[4402\] SIGSEGV/,
  );
  expect(JSON.stringify(update)).toContain("99 %");
  expect(update.at(-1)).toMatch(/blague|joke/);
  const marathon = JSON.stringify(play("run marathon"));
  expect(marathon).toContain("km 30/42");
  expect(marathon).toMatch(/LE MUR|THE WALL/);
  expect(run("run away", lang).steps).toBeUndefined();
  expect(JSON.stringify(run("wk", lang).lines)).toContain('"command":"wk update"');
  expect(complete("wk ")).toBe("wk update");
});
