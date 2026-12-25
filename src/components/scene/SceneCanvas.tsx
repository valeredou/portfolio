"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { Color, type Group, Matrix4, type PerspectiveCamera, type PointLight } from "three";
import { type DeviceKind, type DeviceModel, devices, loadDevice } from "./devices";
import {
  between,
  CAMERA_DISTANCE,
  createLayout,
  createPose,
  isFacing,
  type Layout,
  type Pose,
  screenProjection,
  smoothstep,
  toClipPath,
  toMatrix3d,
  visibleRect,
} from "./geometry";
import { createBackdrop, createStudio } from "./studio";

export type SceneElements = Record<
  "root" | "stage" | "hero" | "name" | "lead" | "notch" | "inner" | "wall",
  HTMLElement
>;

const ARRIVAL_DELAY = 350;
const ARRIVAL_DURATION = 1500;
const NEAR = 5;
const FAR = 18;
// Même limite que le CSS de Scene.module.css.
const PHONE_QUERY = "(max-width: 599px)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Écran allumé : exactement la couleur du fond de la page, une fois passée par le rendu des tons. */
const pageColor = (element: HTMLElement) =>
  new Color(getComputedStyle(element).backgroundColor).addScalar(0.04);

type Props = {
  elements: RefObject<SceneElements | null>;
  /** L'ouverture ne se joue qu'une fois, même si la scène doit être recréée. */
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
}: Props & { dpr: number; setDpr: (dpr: number) => void }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  const resizeCanvas = useThree((state) => state.setDpr);

  const [kind, setKind] = useState<DeviceKind>(() =>
    matchMedia(PHONE_QUERY).matches ? "phone" : "mac",
  );
  const [model, setModel] = useState<DeviceModel | null>(null);
  const studio = useMemo(() => createStudio(gl), [gl]);
  const backdrop = useMemo(createBackdrop, []);
  const rig = useRef<Group>(null);
  const glow = useRef<PointLight>(null);

  // État du mouvement, hors de React : il change à chaque image.
  const motion = useRef({
    started: false,
    travel: 0,
    /** Sans valeur jusqu'à la première image : sur une machine lente, elle montrerait l'ouverture déjà avancée. */
    arrivalStart: 0 as number | null,
    layout: null as Layout | null,
    runway: 1,
    reduced: false,
    pageColor: new Color(),
    lastFrame: 0,
    slowFrames: 0,
  }).current;

  useEffect(() => {
    const phone = matchMedia(PHONE_QUERY);
    const reduced = matchMedia(REDUCED_MOTION_QUERY);
    const update = () => {
      setKind(phone.matches ? "phone" : "mac");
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
      motion.layout = createLayout(
        {
          width: root.clientWidth,
          height: (stage.firstElementChild as HTMLElement).offsetHeight,
          name: {
            x: title.offsetLeft,
            y: title.offsetTop,
            fontSize: Number.parseFloat(getComputedStyle(title).fontSize),
          },
        },
        devices[kind],
      );
      title.style.cssText = placed;
      // 150svh tombe parfois entre deux pixels, où le défilement ne s'arrête pas.
      motion.runway = Math.floor(hero.getBoundingClientRect().height);
      motion.pageColor = pageColor(parts.inner);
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

  // Entrer directement : le navigateur ne sait pas défiler vers un élément incliné en 3D. On remet donc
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
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href*='#']");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || !isOutside()) return;
      if (link.pathname !== location.pathname) return;
      if (inner.querySelector(`[id="${CSS.escape(link.hash.slice(1))}"]`)) flatten();
    };
    inner.addEventListener("focusin", onFocus);
    document.addEventListener("click", onClick);
    return () => {
      clearTimeout(timer);
      removeEventListener("scroll", resume);
      inner.removeEventListener("focusin", onFocus);
      document.removeEventListener("click", onClick);
    };
  }, [elements, invalidate, motion]);

  // La scène démontée rend une page normale.
  useEffect(() => {
    const parts = elements.current;
    return () => {
      motion.started = false;
      if (!parts) return;
      delete parts.root.dataset.on;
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
        parts.notch.style.opacity = parts.lead.style.opacity = "0";
      }
      return;
    }

    motion.arrivalStart ??= now;
    const progress = motion.reduced
      ? 1
      : Math.min(Math.max((now - motion.arrivalStart - ARRIVAL_DELAY) / ARRIVAL_DURATION, 0), 1);
    const arrival = progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2;
    const device = devices[kind];
    const pose = createPose(layout, device, travel, arrival);
    const lit = smoothstep(...device.lightUp, arrival);
    placeHtml(parts, layout, device, travel, arrival, pose, Math.max(0, y - runway), lit);

    if (model && rig.current && glow.current) {
      model.open(arrival);
      model.screen.color.lerpColors(device.off, motion.pageColor, lit);
      glow.current.intensity = device.glow * lit;
      placeRig(rig.current, pose, layout.screen.hinge);
      setProjection(camera as PerspectiveCamera, layout, pose);
    }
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

    if (travel === goal && progress === 1) {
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
        <pointLight ref={glow} args={[0xdfe8ff, 0, 5, 1.6]} position={[0, 0.1, 1]} />
        {model && <primitive object={model.object} />}
      </group>
    </>
  );
}

function clearStyles(parts: SceneElements) {
  for (const { style } of [parts.inner, parts.name, parts.notch, parts.lead, parts.wall]) {
    style.transform = style.clipPath = style.opacity = "";
  }
  parts.name.firstElementChild?.removeAttribute("style");
  parts.stage.style.visibility = "";
}

function placeHtml(
  { stage, inner, wall, name, lead, notch }: SceneElements,
  layout: Layout,
  device: (typeof devices)[DeviceKind],
  travel: number,
  arrival: number,
  pose: Pose,
  /** Pixels déjà défilés au-delà du trajet, tant que le mouvement ne l'a pas rattrapé. */
  overshoot: number,
  /** Écran allumé, de 0 à 1. */
  lit: number,
) {
  const rect = visibleRect(layout, travel);
  const radius = layout.screen.radius * (1 - smoothstep(0.8, 1, travel));
  stage.style.visibility = "";

  // L'intérieur suit l'écran ; vu de dos, le capot le cache.
  const innerRect = { ...rect, y: rect.y + overshoot };
  const projection = screenProjection(layout, pose, innerRect.y);
  const shown = isFacing(projection) ? lit : 0;
  inner.style.transform = toMatrix3d(projection, overshoot);
  inner.style.clipPath = toClipPath(innerRect, radius);
  inner.style.opacity = String(shown);
  // Fond fixe qui couvre tout le trajet, découpé par clipPath : le changer ferait repeindre tout le calque.
  const still = visibleRect(layout, 0);
  wall.style.left = `${still.x}px`;
  wall.style.top = `${still.y}px`;
  wall.style.transform = `translateY(${overshoot}px)`;
  wall.style.width = `${rect.width}px`;
  wall.style.height = `${rect.height * 2}px`;

  // Le nom part de sa place dans la page et ne fait que s'incliner : l'écran vient se placer derrière.
  // Il est écrit à sa taille finale puis réduit, sinon le navigateur l'agrandirait et il serait flou.
  const title = name.firstElementChild as HTMLElement;
  title.style.left = `${layout.name.x}px`;
  title.style.top = `${layout.name.y}px`;
  title.style.fontSize = `${layout.name.fontSize}px`;
  const landed = screenProjection(layout, createPose(layout, device, travel, 1), rect.y);
  name.style.transform = toMatrix3d(between(layout.flatName, landed, arrival));
  name.style.clipPath = toClipPath(rect, radius);
  name.style.opacity = String(1 - smoothstep(...device.nameOut, travel));
  lead.style.opacity = String(1 - smoothstep(0.04, 0.2, travel));

  const { left, top, width, height } = device.notch;
  const box = notch.firstElementChild as HTMLElement;
  notch.style.transform = toMatrix3d(screenProjection(layout, pose, still.y));
  notch.style.opacity = String(shown * (1 - smoothstep(0.8, 1, travel)));
  box.style.left = `${still.x + left * still.width - 1}px`;
  box.style.top = `${still.y + top * still.height - 1}px`;
  box.style.width = `${width * rect.width}px`;
  box.style.height = `${height * rect.height}px`;
  box.style.borderRadius = device.notch.radius;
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
