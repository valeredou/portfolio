import { describe, expect, test } from "vitest";
import { devices } from "@/components/scene/devices";
import { Spring } from "@/components/scene/drops/spring";
import {
  ARRIVAL_END,
  approach,
  arrivalAt,
  createLayout,
  createPose,
  project,
  screenProjection,
  visibleRect,
} from "@/components/scene/geometry";

describe.each([
  { kind: "mac", width: 1280, height: 800 },
  { kind: "mac", width: 1920, height: 1080 },
  { kind: "phone", width: 320, height: 568 },
  { kind: "phone", width: 390, height: 760 },
] as const)("$kind à $width px", ({ kind, width, height }) => {
  const framing = devices[kind];
  const name = { x: width / 2, y: height * 0.4, fontSize: width / 10 };
  const layout = createLayout({ width, height, name }, framing);

  test("le nom projeté au repos garde la hauteur du texte HTML", () => {
    const pose = createPose(layout, framing, 0);
    const projection = screenProjection(layout, pose, visibleRect(layout, 0).y);
    expect(project(projection, layout.name)[1]).toBeCloseTo(name.y);
  });

  test("à la fin le contenu retrouve ses coordonnées CSS et couvre la fenêtre", () => {
    const rect = visibleRect(layout, 1);
    expect(rect.x).toBeLessThanOrEqual(0.001);
    expect(rect.y).toBeLessThanOrEqual(0.001);
    expect(rect.y + rect.height).toBeGreaterThanOrEqual(height - 0.001);
    const projection = screenProjection(layout, createPose(layout, framing, 1), rect.y);
    for (const point of [
      { x: 0, y: 0 },
      { x: width, y: height },
    ]) {
      const [x, y] = project(projection, point);
      expect(x).toBeCloseTo(point.x);
      expect(y).toBeCloseTo(point.y);
    }
  });

  test("les points de la feuille restent alignés après le défilement", () => {
    const distance = visibleRect(layout, 1).y - visibleRect(layout, 0).y;
    expect(distance / 22).toBeCloseTo(Math.round(distance / 22));
    expect(distance).toBeGreaterThanOrEqual(layout.screen.height);
  });
});

test("l'iPhone reste droit et son encoche sort du contenu", () => {
  const phone = devices.phone;
  const layout = createLayout(
    { width: 390, height: 760, name: { x: 195, y: 300, fontSize: 48 } },
    phone,
  );
  for (const t of [0, 0.2, 0.5, 0.8, 1]) {
    expect(createPose(layout, phone, t)).toMatchObject({ yaw: 0, pitch: 0, tilt: 0 });
  }
  expect(visibleRect(layout, 1).y + layout.screen.height * phone.notch.height).toBeLessThanOrEqual(
    0.001,
  );
});

test("le nom tombe avant le rebond, puis l'appareil s'immobilise", () => {
  expect(arrivalAt(-1)).toEqual({ device: 1, name: 1, push: 0, ripple: 0 });
  expect(arrivalAt(0.6).name).toBeGreaterThan(0);
  expect(arrivalAt(0.6).name).toBeLessThan(1);
  expect(arrivalAt(1.1).name).toBe(0);
  expect(arrivalAt(1.1).push).toBeGreaterThan(0);
  expect(arrivalAt(ARRIVAL_END)).toMatchObject({ name: 0, device: 0, push: 0 });
});

test("l'arrivée part de face et retrouve la pose inclinée", () => {
  const pose = { x: 4, y: 7, scale: 2, yaw: 1, pitch: 1, tilt: 1, lift: 1 };
  const start = { x: 0, y: 0, scale: 8 };
  expect(approach(pose, start, 1)).toEqual({ ...start, yaw: 0, pitch: 0, tilt: 0, lift: 0 });
  expect(approach(pose, start, 0.5).scale).toBeCloseTo(4);
  expect(approach(pose, start, 0)).toEqual(pose);
});

test("la goutte peut changer de cible en mouvement puis s'arrête", () => {
  const spring = new Spring(180, 22);
  expect(spring.step(1, 16)).toBe(true);
  expect(spring.value).toBeGreaterThan(0);
  for (let frame = 0; frame < 120; frame++) {
    if (!spring.step(-1, 16)) break;
  }
  expect(spring.value).toBe(-1);
  expect(spring.velocity).toBe(0);
  expect(spring.step(-1, 16)).toBe(false);
});

test("une image lente ne provoque pas de saut et le mouvement réduit est immédiat", () => {
  const spring = new Spring(180, 22);
  spring.step(1, 1000);
  expect(spring.value).toBeGreaterThan(0);
  expect(spring.value).toBeLessThan(1);
  expect(spring.step(2, 16, true)).toBe(false);
  expect(spring.value).toBe(2);
  expect(spring.velocity).toBe(0);
});
