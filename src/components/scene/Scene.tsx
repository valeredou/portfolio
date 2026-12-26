"use client";

import { Component, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { startMenuScroll } from "./menuScroll";
import { currentDevice, downloadModel } from "./models";
import styles from "./Scene.module.css";
import type { SceneElements } from "./SceneCanvas";

// Fichier séparé : Three.js n'est demandé qu'au premier affichage de SceneCanvas.
const SceneCanvas = lazy(() => import("./SceneCanvas"));

const MAX_ATTEMPTS = 3;
// Même limite que dans Scene.module.css.
const LOW_QUERY = "(max-height: 499px) and (orientation: landscape)";

/**
 * Accueil en 3D : le nom et le métier, puis les rubriques (`children`) dans l'écran d'un appareil.
 * Le HTML est complet sans la scène, qui s'installe par-dessus une fois la page affichée.
 */
export function Scene({
  name,
  lead,
  children,
}: {
  name: string;
  lead: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const elements = useRef<SceneElements | null>(null);
  const arrived = useRef(false);
  const [state, setState] = useState<"waiting" | "loading" | "flat">("waiting");
  const [attempt, setAttempt] = useState(0);
  const [low, setLow] = useState(false);

  useEffect(() => {
    const query = matchMedia(LOW_QUERY);
    const update = () => setLow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!root.current) return;
    const find = (part: string) =>
      root.current?.querySelector(`[data-part=${part}]`) as HTMLElement;
    elements.current = {
      root: root.current,
      stage: find("stage"),
      hero: find("hero"),
      sketch: find("sketch"),
      name: find("name"),
      lead: find("lead"),
      notch: find("notch"),
      inner: find("inner"),
      wall: find("wall"),
    };
    const unmounted = new AbortController();
    startMenuScroll(root.current, elements.current.inner, unmounted.signal);
    const load = () => {
      if (!hasWebGL()) return setState("flat");
      setState("loading");
      // Un échec est traité par SceneCanvas, qui attend le même téléchargement.
      if (!matchMedia(LOW_QUERY).matches) downloadModel(currentDevice()).catch(() => {});
    };
    if (document.readyState === "complete") load();
    else addEventListener("load", load, { once: true });
    return () => {
      removeEventListener("load", load);
      unmounted.abort();
    };
  }, []);

  // iOS peut reprendre le contexte WebGL d'un onglet en arrière-plan : la scène est alors recréée.
  const [onLost] = useState(() => () => setAttempt((n) => n + 1));
  const [onError] = useState(() => (error: unknown) => {
    console.error(error);
    setState("flat");
  });
  const flat = state === "flat" || attempt >= MAX_ATTEMPTS;

  return (
    <div ref={root} className={styles.root} data-flat={flat || undefined}>
      <div className={styles.stage} data-part="stage" aria-hidden="true">
        <div>
          {state === "loading" && !flat && !low && (
            <ErrorBoundary key={attempt} onError={onError}>
              <Suspense>
                <SceneCanvas
                  elements={elements}
                  arrived={arrived}
                  onLost={onLost}
                  onError={onError}
                />
              </Suspense>
            </ErrorBoundary>
          )}
        </div>
      </div>
      <div className={styles.hero} data-part="hero">
        <div className={styles.sketch} data-part="sketch" aria-hidden="true">
          <div className={styles.base} />
          <div className={styles.lid}>
            <div className={styles.bar}>
              <i />
            </div>
          </div>
        </div>
        <div className={styles.name} data-part="name">
          <h1>{name}</h1>
        </div>
        <div className={styles.lead} data-part="lead">
          <p>{lead}</p>
        </div>
        <div className={styles.notch} data-part="notch" aria-hidden="true">
          <div />
        </div>
      </div>
      <div className={styles.pin}>
        <div className={styles.inner} data-part="inner">
          <div className={styles.wall} data-part="wall" aria-hidden="true">
            <canvas data-ground />
            <div data-calm />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

function hasWebGL() {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!gl;
}

class ErrorBoundary extends Component<{ onError: (error: unknown) => void; children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
