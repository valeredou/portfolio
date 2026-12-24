"use client";

import { useEffect, useState } from "react";

/** Mesures de l'appareil qui ouvre la page : c'est le seul moyen d'en obtenir sur un vrai iPhone. */
export function Stats() {
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const gaps: number[] = [];
    let last = 0;
    let lastScroll = 0;
    let running = false;
    // Écart entre deux images pendant le défilement du trajet ; s'arrête avec lui.
    const tick = (now: number) => {
      if (last) gaps.push(now - last);
      last = now;
      running = now - lastScroll < 150;
      if (running) requestAnimationFrame(tick);
      else show();
    };
    const onScroll = () => {
      lastScroll = performance.now();
      if (running || scrollY > innerHeight * 1.5) return;
      running = true;
      last = 0;
      requestAnimationFrame(tick);
    };
    const show = () => {
      const sorted = gaps.toSorted((a, b) => a - b);
      const at = (part: number) =>
        `${(sorted[Math.floor(sorted.length * part)] ?? 0).toFixed(1)} ms`;
      const start = performance.getEntriesByName("scene-start")[0]?.startTime;
      const canvas = document.querySelector("canvas");
      setLines([
        `Scène prête après ${start ? `${(start / 1000).toFixed(2)} s` : "(pas encore)"}`,
        `Écart entre images dans le trajet : médiane ${at(0.5)}, 95e centile ${at(0.95)}, pire ${at(0.999)}, ${gaps.length} images`,
        `Fenêtre ${innerWidth} × ${innerHeight}, écran ×${devicePixelRatio}, dessin ${canvas?.width} × ${canvas?.height}`,
        navigator.userAgent,
      ]);
    };
    show();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div data-testid="stats">
      <h3>Mesures de cet appareil</h3>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
