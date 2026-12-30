"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { type Group, Matrix4, type PerspectiveCamera } from "three";
import { type DeviceModel, devices, loadDevice } from "./devices";
import { createDrops, HANDOFF, START } from "./drops/drops";
import { Spring } from "./drops/spring";
import {
  ARRIVAL_END,
  approach,
  arrivalAt,
  blend,
  CAMERA_DISTANCE,
  createLayout,
  createPose,
  createTypingPose,
  type Layout,
  mix,
  type Pose,
  screenProjection,
  smoothstep,
  toClipPath,
  toMatrix3d,
  visibleRect,
} from "./geometry";
import { bridge } from "./keyboard/bridge";
import { createKeyboard } from "./keyboard/keyboard";
import { currentDevice, type DeviceKind, PHONE_QUERY } from "./models";
import { createBackdrop, createStudio } from "./studio";

export type SceneElements = Record<
  "root" | "stage" | "hero" | "paper" | "name" | "lead" | "notch" | "inner" | "wall" | "links",
  HTMLElement
>;

/** Le temps que la première image, identique à la page, soit à l'écran. */
const ARRIVAL_DELAY = 100;
/** Part du trajet où le clavier n'est plus assez visible pour répondre. */
const KEYBOARD_END = 0.35;
/** Largeur minimale de l'écran 3D, en pixels, pour y lire un terminal. */
const MIN_TERMINAL = 460;
const NEAR = 5;
const FAR = 18;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

type Props = {
  elements: RefObject<SceneElements | null>;
  /** L'arrivée ne se joue qu'une fois, même si la scène doit être recréée. */
  arrived: RefObject<boolean>;
  onLost: () => void;
  onError: (error: unknown) => void;
};

export default function SceneCanvas(props: Props) {
  const [dpr, setDpr] = useState(() => Math.min(devicePixelRatio, 2));
  return (
    <Canvas
      frameloop="demand"
      flat
      linear
      dpr={dpr}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
      camera={{ position: [0, 0, CAMERA_DISTANCE], manual: true }}
      resize={{ scroll: false }}
      style={{ pointerEvents: "none" }}
    >
      <Rig {...props} dpr={dpr} setDpr={setDpr} />
    </Canvas>
  );
}

function Rig({
  elements,
  arrived,
  onLost,
  onError,
  dpr,
  setDpr,
}: Props & {
  dpr: number;
  setDpr: (dpr: number) => void;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const resizeCanvas = useThree((state) => state.setDpr);

  const [kind, setKind] = useState<DeviceKind>(currentDevice);
  const [model, setModel] = useState<DeviceModel | null>(null);
  const studio = useMemo(() => createStudio(gl), [gl]);
  const backdrop = useMemo(createBackdrop, []);
  const rig = useRef<Group>(null);
  const drops = useMemo(() => {
    const links = elements.current?.links;
    return links ? createDrops(kind, gl, invalidate, links) : null;
  }, [elements, gl, invalidate, kind]);
  useEffect(() => drops?.start(), [drops]);
  const keyboard = useMemo(
    () => (model?.keys ? createKeyboard(model.keys, invalidate) : null),
    [invalidate, model],
  );

  // État du mouvement, hors de React : il change à chaque image.
  const motion = useRef({
    started: false,
    travel: 0,
    /** Sans valeur jusqu'à la première image : sur une machine lente, elle montrerait l'arrivée déjà avancée. */
    arrivalStart: 0 as number | null,
    layout: null as Layout | null,
    runway: 1,
    reduced: false,
    /** Le nom tel que la page l'affichait en attendant. */
    waiting: { x: 0, y: 0, fontSize: 0 },
    lastFrame: 0,
    slowFrames: 0,
    /** De 0 à 1 : l'appareil tourné vers la personne, terminal à l'écran. */
    typing: new Spring(90, 19),
  }).current;

  useEffect(() => {
    if (!keyboard) return;
    const stop = keyboard.start();
    bridge.wake = () => invalidate();
    bridge.canHost = () => {
      const { layout } = motion;
      if (!motion.started || !layout || motion.travel >= KEYBOARD_END) return false;
      const { screen } = devices.mac;
      return 2 * screen.halfWidth * createTypingPose(layout, devices.mac).scale >= MIN_TERMINAL;
    };
    return () => {
      stop();
      bridge.wake = () => {};
      bridge.canHost = () => false;
      bridge.onLost();
    };
  }, [invalidate, keyboard, motion]);

  useEffect(() => {
    const phone = matchMedia(PHONE_QUERY);
    const reduced = matchMedia(REDUCED_MOTION_QUERY);
    const update = () => {
      setKind(currentDevice());
      motion.reduced = reduced.matches;
      invalidate();
    };
    update();
    phone.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => {
      phone.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
    };
  }, [invalidate, motion]);

  // Mesure ce que le CSS a posé. svh et lvh ne changent pas quand la barre de Safari se replie.
  useEffect(() => {
    const parts = elements.current;
    if (!parts) return;
    const measure = () => {
      const { stage, hero, name, root } = parts;
      const title = name.firstElementChild as HTMLElement;
      // Remis avant la fin de la mesure : sinon le nom s'afficherait une image à sa taille d'origine.
      const placed = title.style.cssText;
      title.style.cssText = "";
      root.dataset.measure = "";
      motion.layout = createLayout(
        {
          width: root.clientWidth,
          height: (stage.firstElementChild as HTMLElement).offsetHeight,
          name: measureName(title),
        },
        devices[kind],
      );
      delete root.dataset.measure;
      title.style.cssText = placed;
      // 150svh tombe parfois entre deux pixels, où le défilement ne s'arrête pas.
      motion.runway = Math.floor(hero.getBoundingClientRect().height);
      invalidate();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parts.root);
    return () => observer.disconnect();
  }, [elements, invalidate, kind, motion]);

  useEffect(() => {
    let current = true;
    setModel(null);
    loadDevice(kind).then(
      (loaded) => current && setModel(loaded),
      (error) => current && onError(error),
    );
    return () => {
      current = false;
    };
  }, [kind, onError]);

  // Une fois le modèle prêt, la scène s'installe quand la page est tout en haut ou déjà à l'intérieur :
  // jamais au milieu, où elle ferait sauter ce que la personne regarde.
  useEffect(() => {
    const parts = elements.current;
    if (!parts || !model) return;
    let current = true;
    const start = () => {
      const inside = scrollY >= motion.runway;
      if (motion.started || (scrollY > 0 && !inside)) return;
      motion.started = true;
      motion.travel = inside ? 1 : 0;
      motion.arrivalStart = arrived.current || inside ? 0 : null;
      arrived.current = true;
      performance.mark("scene-start");
      motion.waiting = measureName(parts.name.firstElementChild as HTMLElement);
      parts.root.dataset.on = "";
      invalidate();
    };
    gl.compileAsync(scene, camera)
      .then(() => gl.compileAsync(backdrop.scene, camera))
      .then(() => {
        if (!current) return;
        start();
        invalidate();
        addEventListener("scroll", start, { passive: true });
      }, onError);
    return () => {
      current = false;
      removeEventListener("scroll", start);
    };
  }, [arrived, backdrop, camera, elements, gl, invalidate, model, motion, onError, scene]);

  useEffect(() => {
    const wake = () => invalidate();
    addEventListener("scroll", wake, { passive: true });
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      removeEventListener("scroll", wake);
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [gl, invalidate, onLost]);

  // Entrer directement au clavier : le navigateur ne sait pas défiler vers un élément incliné en 3D. On remet donc
  // la page à plat (même hauteur, mêmes positions) le temps qu'il fasse son défilement normal.
  useEffect(() => {
    const parts = elements.current;
    if (!parts) return;
    const { root, inner } = parts;
    let timer = 0;
    const resume = () => {
      clearTimeout(timer);
      removeEventListener("scroll", resume);
      if (!motion.started) return;
      root.dataset.on = "";
      invalidate();
    };
    const flatten = () => {
      delete root.dataset.on;
      clearStyles(parts);
      motion.travel = 1;
      addEventListener("scroll", resume);
      timer = window.setTimeout(resume, 100);
    };
    const isOutside = () => motion.started && motion.travel < 1;

    const onFocus = ({ target }: FocusEvent) => {
      const element = target as HTMLElement;
      // Modale ouverte d'un clic pendant le trajet : on entre aussi, le verre part de la case à sa vraie place.
      if (!isOutside() || !element.matches(":focus-visible, dialog *")) return;
      flatten();
      const top = element.getBoundingClientRect().top + scrollY - innerHeight * 0.6;
      scrollTo({ top: Math.max(Math.ceil(motion.runway), top), behavior: "instant" });
    };
    inner.addEventListener("focusin", onFocus);
    return () => {
      clearTimeout(timer);
      removeEventListener("scroll", resume);
      inner.removeEventListener("focusin", onFocus);
    };
  }, [elements, invalidate, motion]);

  // La scène démontée rend une page normale.
  useEffect(() => {
    const parts = elements.current;
    return () => {
      motion.started = false;
      if (!parts) return;
      delete parts.root.dataset.on;
      delete parts.links.dataset.ready;
      clearStyles(parts);
    };
  }, [elements, motion]);

  // Priorité 1 : R3F ne dessine plus de lui-même. HTML et 3D bougent ainsi dans la même image.
  useFrame(() => {
    const parts = elements.current;
    const { layout, runway } = motion;
    if (!motion.started || !parts || !layout || !("on" in parts.root.dataset)) return;

    const now = performance.now();
    // Temps réel, sans plafond : sur une machine lente, la scène rejoint la page en autant de temps.
    const elapsed = motion.lastFrame ? now - motion.lastFrame : 16;
    motion.lastFrame = now;

    const y = Math.max(scrollY, 0);
    let goal = Math.min(y / runway, 1);
    if (motion.reduced) goal = Math.round(goal);
    const wasInside = motion.travel === 1;
    if (motion.reduced) motion.travel = goal;
    else motion.travel += (goal - motion.travel) * (1 - Math.exp(-elapsed * 0.014));
    if (Math.abs(goal - motion.travel) < 0.0008) motion.travel = goal;
    const { travel } = motion;

    // Dans la page : plus rien à dessiner.
    if (travel === 1) {
      if (!wasInside || parts.stage.style.visibility !== "hidden") {
        clearStyles(parts);
        parts.stage.style.visibility = "hidden";
        parts.name.style.clipPath = "inset(0)";
        for (const part of [parts.notch, parts.lead, parts.paper]) part.style.opacity = "0";
        drops?.update(null);
        keyboard?.update(null, 0, true);
        motion.typing.step(0, 0, true);
      }
      return;
    }

    motion.arrivalStart ??= now;
    const since = (now - motion.arrivalStart - ARRIVAL_DELAY) / 1000;
    const seconds = motion.reduced ? ARRIVAL_END : Math.min(since, ARRIVAL_END);
    const arrival = arrivalAt(seconds);
    const device = devices[kind];
    // Le choc : l'appareil recule, et l'écran bascule un peu sur sa charnière.
    const target = createPose(layout, device, travel);
    const hit = arrival.push * (1 - smoothstep(0, 0.3, travel));
    target.scale *= 1 - 0.035 * hit;
    target.tilt += device.flex * hit;
    const page = { scale: layout.fullScale, x: layout.width / 2, y: layout.endY };
    const turning = motion.typing.step(Number(bridge.open), elapsed, motion.reduced);
    const typing = motion.typing.value;
    const front = createTypingPose(layout, device);
    const pose = blend(approach(target, page, arrival.device), front, typing);
    const { waiting } = motion;
    const waitingScale = waiting.fontSize / (device.nameSize * 2 * device.screen.halfWidth);
    const namePose = blend(
      approach(target, { ...waiting, scale: waitingScale }, arrival.name),
      front,
      typing,
    );
    if (bridge.screen && typing) placeTerminal(bridge.screen, layout, device, pose, front, travel);
    placeHtml(parts, layout, device, {
      travel,
      pose,
      namePose,
      y,
      overshoot: Math.max(0, y - runway),
      left: arrival.device,
      height: Math.max(arrival.name - Math.max(arrival.device, 0), 0),
      shown: smoothstep(HANDOFF, HANDOFF + 0.03, travel),
    });

    if (model && rig.current) {
      const { uniforms } = model.panel.material;
      const still = visibleRect(layout, 0);
      uniforms.strip.value.set(layout.width / 2, still.y + still.height / 2, layout.fullScale);
      uniforms.size.value.set(still.width / 2, still.height / 2);
      uniforms.calm.value.set(device.calm[0], device.calm[1]).multiply(uniforms.size.value);
      const { notch } = device;
      const bottom = notch.height * still.height;
      uniforms.notch.value.set(
        (notch.width * still.width) / 2,
        bottom - still.height / 2,
        notch.corner * bottom,
      );
      // Vus réduits sur grand écran, les points grossissent, comme `thick` dans glass/shader.ts.
      uniforms.thick.value = kind === "mac" ? 2 - Math.min(Math.max(arrival.device, 0), 1) : 1;
      uniforms.time.value = arrival.ripple;
      placeRig(rig.current, pose, layout.screen.hinge);
      setProjection(camera as PerspectiveCamera, layout, pose);
    }
    const busy = drops?.update({
      ...{ layout, pose, travel, elapsed },
      camera: camera as PerspectiveCamera,
      // Devant le terminal, elles rentrent dans le bord de l'écran, par où elles sont venues.
      seconds: typing
        ? Math.min(since, mix(START + 1.72, START, Math.min(typing * 1.6, 1)))
        : since,
      reduced: motion.reduced && !typing,
    });
    const typed = keyboard?.update(
      travel < KEYBOARD_END
        ? { camera: camera as PerspectiveCamera, width: layout.width, height: layout.height }
        : null,
      elapsed,
      motion.reduced,
    );
    // Appareil trop lent : moins de pixels, même mouvement. 30 images/s peut être l'économie d'énergie de
    // l'iPhone : la seconde baisse attend donc un vrai ralentissement.
    if (elapsed < 1000) {
      const slow = elapsed > (dpr > 1.5 ? 24 : 40);
      motion.slowFrames = slow ? motion.slowFrames + 1 : Math.max(0, motion.slowFrames - 1);
      if (motion.slowFrames > 14 && dpr > 1) {
        motion.slowFrames = 0;
        const next = dpr > 1.5 ? 1.5 : 1;
        // Le canvas se vide en changeant de taille : tout de suite, donc juste avant d'être redessiné.
        resizeCanvas(next);
        setDpr(next);
      }
    }
    const width = Math.round(layout.width * gl.getPixelRatio());
    const height = Math.round(layout.height * gl.getPixelRatio());
    if (backdrop.target.width !== width || backdrop.target.height !== height) {
      backdrop.target.setSize(width, height);
      backdrop.uniforms.size.value.set(layout.width, layout.height);
      backdrop.uniforms.ratio.value = gl.getPixelRatio();
    }
    gl.setRenderTarget(backdrop.target);
    gl.setClearColor(0x000000, 0);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.render(backdrop.scene, camera);
    drops?.draw(backdrop.scene, camera as PerspectiveCamera);

    const still = typing === 1 || !busy;
    if (travel === goal && seconds === ARRIVAL_END && still && !turning && !typed) {
      motion.lastFrame = 0;
      return;
    }
    invalidate();
  }, 1);

  return (
    <>
      <primitive object={studio} attach="environment" />
      <directionalLight args={[0xffffff, 1.1]} position={[-3, 6, 5]} />
      <group ref={rig} matrixAutoUpdate={false}>
        <pointLight args={[0xdfe8ff, devices[kind].glow, 5, 1.6]} position={[0, 0.1, 1]} />
        {model && <primitive object={model.object} />}
        {drops && <primitive object={drops.object} />}
      </group>
    </>
  );
}

const measureName = (title: HTMLElement) => ({
  x: title.offsetLeft,
  y: title.offsetTop,
  fontSize: Number.parseFloat(getComputedStyle(title).fontSize),
});

function clearStyles(parts: SceneElements) {
  for (const { style } of [
    parts.inner,
    parts.paper,
    parts.name,
    parts.notch,
    parts.lead,
    parts.wall,
  ]) {
    style.transform = style.clipPath = style.opacity = "";
  }
  parts.name.firstElementChild?.removeAttribute("style");
  parts.stage.style.visibility = "";
}

function placeHtml(
  { stage, inner, wall, paper, name, lead, notch }: SceneElements,
  layout: Layout,
  device: (typeof devices)[DeviceKind],
  {
    travel,
    pose,
    namePose,
    y,
    overshoot,
    left: remaining,
    height: nameHeight,
    shown,
  }: {
    travel: number;
    pose: Pose;
    /** Avant de se poser, le nom suit son propre chemin. */
    namePose: Pose;
    /** Défilement de la page. */
    y: number;
    /** Pixels déjà défilés au-delà du trajet, tant que le mouvement ne l'a pas rattrapé. */
    overshoot: number;
    /** Recul qu'il reste à faire, de 1 à 0. */
    left: number;
    /** Hauteur du nom au-dessus de l'écran, de 0 à 1. */
    height: number;
    /** Opacité de l'intérieur : avant, l'écran 3D dessine lui-même les points, sous les gouttes. */
    shown: number;
  },
) {
  const rect = visibleRect(layout, travel);
  const radius = layout.screen.radius * (1 - smoothstep(0.8, 1, travel));
  stage.style.visibility = "";

  // L'intérieur suit l'écran.
  const innerRect = { ...rect, y: rect.y + overshoot };
  inner.style.transform = toMatrix3d(screenProjection(layout, pose, innerRect.y), overshoot);
  inner.style.clipPath = toClipPath(innerRect, radius);
  inner.style.opacity = String(shown);
  // Fond fixe qui couvre tout le trajet, découpé par clipPath : le changer ferait repeindre tout le calque.
  const still = visibleRect(layout, 0);
  wall.style.left = `${still.x}px`;
  wall.style.top = `${still.y}px`;
  wall.style.transform = `translateY(${overshoot}px)`;
  wall.style.width = `${rect.width}px`;
  wall.style.height = `${rect.height + layout.gap}px`;

  // La page qui attendait recule avec l'écran, le temps de lui laisser la place.
  paper.style.transform = toMatrix3d(screenProjection(layout, pose, still.y + layout.gap), y);
  paper.style.opacity = String(smoothstep(0.86, 1, remaining));
  // Il est écrit à sa taille finale puis réduit, sinon le navigateur l'agrandirait et il serait flou.
  const title = name.firstElementChild as HTMLElement;
  title.style.left = `${layout.name.x}px`;
  title.style.top = `${layout.name.y}px`;
  title.style.fontSize = `${layout.name.fontSize}px`;
  title.style.textShadow = nameHeight
    ? `0 ${0.3 * nameHeight}em ${0.16 * nameHeight}em rgb(20 28 40 / ${Math.min(nameHeight, 0.4) * 0.7})`
    : "";
  name.style.transform = toMatrix3d(screenProjection(layout, namePose, rect.y));
  name.style.clipPath = toClipPath(rect, radius);
  name.style.opacity = String(1 - smoothstep(...device.nameOut, travel));
  // Le métier s'efface pendant que l'appareil passe derrière lui.
  const free = Math.max(smoothstep(0.9, 1, remaining), 1 - smoothstep(0, 0.12, remaining));
  lead.style.opacity = String(free * (1 - smoothstep(0.04, 0.2, travel)));

  // Redessinée par-dessus le HTML, donc pas avant lui : Safari sur iPhone donne à sa barre d'état la couleur
  // d'un élément épinglé qui passe en haut de la page, et la garde. Jusque-là, elle est dans screen.ts.
  const { width, height, corner } = device.notch;
  const box = notch.firstElementChild as HTMLElement;
  const round = corner * height * rect.height;
  notch.style.transform = toMatrix3d(screenProjection(layout, pose, still.y));
  notch.style.opacity = String(shown && 1 - smoothstep(0.8, 1, travel));
  box.style.left = `${still.x + ((1 - width) / 2) * still.width - 1}px`;
  box.style.top = `${still.y - 1}px`;
  box.style.width = `${width * rect.width + 2}px`;
  box.style.height = `${height * rect.height + 1}px`;
  box.style.borderRadius = `0 0 ${round}px ${round}px`;
}

/** Le terminal, à plat sur l'écran 3D : composé à sa taille finale, il suit l'appareil pendant qu'il se tourne. */
function placeTerminal(
  { style }: HTMLElement,
  layout: Layout,
  device: (typeof devices)[DeviceKind],
  pose: Pose,
  front: Pose,
  travel: number,
) {
  const { halfWidth, halfHeight, cornerRadius } = device.screen;
  const { x, y } = visibleRect(layout, travel);
  // Un peu plus grand que la dalle : son bord clair ne dépasse pas.
  const over = 2;
  const width = Math.round(2 * halfWidth * front.scale);
  style.width = `${width + 2 * over}px`;
  style.height = `${Math.round(2 * halfHeight * front.scale) + 2 * over}px`;
  style.borderRadius = `${cornerRadius * front.scale + over}px`;
  const zoom = layout.screen.width / width;
  style.transform = `${toMatrix3d(screenProjection(layout, pose, y))} translate(${x - over * zoom}px, ${y - over * zoom}px) scale(${zoom})`;
}

const step = new Matrix4();

function placeRig(rig: Group, pose: Pose, hinge: number) {
  rig.matrix
    .makeTranslation(0, pose.lift, 0)
    .multiply(step.makeRotationX(pose.pitch))
    .multiply(step.makeRotationY(pose.yaw))
    .multiply(step.makeTranslation(0, -hinge, 0))
    .multiply(step.makeRotationX(-pose.tilt))
    .multiply(step.makeTranslation(0, hinge, 0));
  rig.matrixWorldNeedsUpdate = true;
}

/** Projection écrite à la main : la même formule que le matrix3d du HTML posé sur l'écran. */
function setProjection(camera: PerspectiveCamera, { width, height }: Layout, pose: Pose) {
  const zoom = 2 * CAMERA_DISTANCE * pose.scale;
  camera.projectionMatrix.set(
    ...[zoom / width, 0, 1 - (2 * pose.x) / width, 0],
    ...[0, zoom / height, (2 * pose.y) / height - 1, 0],
    ...[0, 0, -(FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)],
    ...[0, 0, -1, 0],
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
