"use client";

import { useEffect, useRef } from "react";
import styles from "./Glass.module.css";
import { startGlass } from "./startGlass";

/** Décor en verre du parent, qui doit être positionné. Voir `startGlass` pour les attributs attendus. */
export function Glass() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const unmounted = new AbortController();
    if (canvas.current) startGlass(canvas.current, unmounted.signal);
    return () => unmounted.abort();
  }, []);
  // biome-ignore lint/a11y/noAriaHiddenOnFocusable: un canvas sans tabindex ne prend pas le focus
  return <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />;
}
