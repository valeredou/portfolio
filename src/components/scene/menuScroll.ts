/** Durée du trajet vers une rubrique, en ms : assez longue pour voir l'entrée dans l'écran. */
const duration = (distance: number) => Math.min(500 + distance * 0.45, 1400);

/**
 * Un lien du menu mène à sa rubrique par un défilement visible. Celui du navigateur ne convient pas :
 * il ne sait pas viser un contenu incliné en 3D, et Safari le termine en 0,3 s.
 * Molette, doigt ou souris l'arrêtent ; une touche du clavier mène tout de suite à la fin.
 */
export function startMenuScroll(root: HTMLElement, inner: HTMLElement, signal: AbortSignal) {
  let stop = () => {};

  /** Où le navigateur placerait la rubrique, la page remise à plat le temps de la mesure : rien n'est affiché. */
  const measure = (section: Element) => {
    const start = scrollY;
    const { transform } = inner.style;
    const on = root.dataset.on;
    delete root.dataset.on;
    inner.style.transform = "";
    section.scrollIntoView({ behavior: "instant" });
    const end = scrollY;
    if (on !== undefined) root.dataset.on = on;
    inner.style.transform = transform;
    scrollTo({ top: start, behavior: "instant" });
    return end;
  };

  const go = (section: Element, hash: string) => {
    stop();
    const running = new AbortController();
    const start = scrollY;
    const end = measure(section);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let time = reduced ? 0 : duration(Math.abs(end - start));
    let request = 0;
    const began = performance.now();
    const step = () => {
      const t = time ? Math.min((performance.now() - began) / time, 1) : 1;
      const eased = (1 - Math.cos(Math.PI * t)) / 2; // part tout de suite : le bouton répond
      scrollTo({ top: start + (end - start) * eased, behavior: "instant" });
      // La scène suit avec un léger retard : on attend qu'elle ait fini d'entrer.
      if (t < 1 || inner.style.transform) {
        request = requestAnimationFrame(step);
        return;
      }
      stop();
      // Déjà sur place : le navigateur ne fait que changer l'adresse et le point de départ du clavier.
      location.hash = hash;
    };
    stop = () => {
      cancelAnimationFrame(request);
      running.abort();
    };
    const options = { passive: true, signal: running.signal };
    for (const type of ["wheel", "touchstart", "pointerdown", "popstate"]) {
      addEventListener(type, stop, options);
    }
    addEventListener("keydown", () => (time = 0), options);
    request = requestAnimationFrame(step);
  };

  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href*='#']");
    if (!link || link.pathname !== location.pathname) return;
    const section = document.getElementById(link.hash.slice(1));
    if (!section || !inner.contains(section)) return;
    event.preventDefault();
    go(section, link.hash);
  };
  document.addEventListener("click", onClick, { signal });
  signal.addEventListener("abort", () => stop());
}
