import { fragmentShader, vertexShader } from "./shader";

const hues = [
  [0.98, 0.74, 0.56],
  [0.6, 0.84, 0.71],
  [0.6, 0.74, 0.96],
  [0.96, 0.83, 0.5],
  [0.96, 0.68, 0.73],
];
/** Marge dessinée au-dessus et au-dessous de l'écran : le défilement n'attend pas le dessin. Voir Glass.module.css. */
const overscan = 110;

/** Vrai si le processeur dessine à la place d'une carte graphique : la page deviendrait inutilisable. */
function isSoftware(gl: WebGL2RenderingContext) {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
}

async function createProgram(gl: WebGL2RenderingContext, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  // La première compilation prend plusieurs centaines de millisecondes : elle ne doit pas bloquer la page.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    if (gl.isContextLost()) return null;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(program));
  return null;
}

/**
 * Dessine le quadrillage et le verre derrière le contenu du parent du canvas :
 * `data-pane` marque une case en verre, `data-calm` un texte posé sur le quadrillage,
 * et un `<dialog>` ouvert devient le panneau vers lequel le verre actif grandit.
 * `canvas[data-ground]`, facultatif, reçoit le même fond là où il déborde de la page : une image fixe.
 * Le parent peut être transformé en 3D, mais pas l'élément dans lequel il est positionné.
 * Le parent porte `data-glass` tant que le verre est dessiné ; sans lui, le CSS affiche des panneaux clairs.
 * `signal` arrête tout. Si le dessin est impossible, la page garde ses panneaux clairs.
 */
export async function startGlass(canvas: HTMLCanvasElement, unmounted: AbortSignal) {
  const container = canvas.parentElement;
  if (!container || matchMedia("(forced-colors: active)").matches) return;
  const paneElements = [...container.querySelectorAll<HTMLElement>("[data-pane]")];
  const calmElements = [...container.querySelectorAll<HTMLElement>("[data-calm]")];
  const dialogs = [...container.querySelectorAll("dialog")];
  const ground = container.querySelector<HTMLCanvasElement>("canvas[data-ground]");
  const gl = canvas.getContext("webgl2", { antialias: false, failIfMajorPerformanceCaveat: true });
  if (!gl || isSoftware(gl)) return;
  const program = await createProgram(gl, fragmentShader(paneElements.length, calmElements.length));
  if (!program || unmounted.aborted) return;
  // biome-ignore lint/correctness/useHookAtTopLevel: useProgram vient de WebGL, pas de React
  gl.useProgram(program);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    res: uniform("res"),
    org: uniform("org"),
    dpr: uniform("dpr"),
    open: uniform("open"),
    lens: uniform("lens"),
    lrad: uniform("lrad"),
    thick: uniform("thick"),
    calm: uniform("calm"),
    hue: uniform("hue"),
    solid: uniform("solid"),
    flow: uniform("flow"),
    panes: uniform("panes"),
    radii: uniform("radii"),
  };
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const solid = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)");

  let panes: number[][] = []; // centre x, centre y, demi-largeur, demi-hauteur, rayon
  let active = 0;
  let opened = 0;
  let pressed = false;
  let press = 0;
  let quality = 1;
  let slowFrames = 0;
  let last = 0;
  let request = 0;
  let drawnTop = 0;
  let drawnGround = "";
  const lens = [0, 0, 0, 0, 0].map((x) => ({ x, v: 0 }));
  const hue = [...hues[0]];

  const radius = (element: HTMLElement) =>
    Number.parseFloat(getComputedStyle(element).borderTopLeftRadius);
  // offsetLeft plutôt que getBoundingClientRect : juste même si le conteneur est transformé en 3D.
  const rect = (element: HTMLElement) => {
    const w = element.offsetWidth / 2;
    const h = element.offsetHeight / 2;
    let x = w;
    let y = h;
    if (!element.offsetParent) return [-1e4, -1e4, 0, 0]; // masqué
    for (let e: Element | null = element; e instanceof HTMLElement && e !== container; ) {
      x += e.offsetLeft;
      y += e.offsetTop;
      e = e.offsetParent;
    }
    return [x, y, w, h];
  };
  /** Place du conteneur dans la fenêtre, sans sa transformation. */
  const origin = () => {
    const { left = 0, top = 0 } = container.offsetParent?.getBoundingClientRect() ?? {};
    return { left: left + container.offsetLeft, top: top + container.offsetTop };
  };
  const canvasTop = () => {
    const above = Math.round(-origin().top) - overscan;
    return Math.min(Math.max(above, 0), container.clientHeight - canvas.clientHeight);
  };

  const goal = () => {
    const panel = dialogs.find((dialog) => dialog.open);
    if (!panel) return { panel, target: panes[active] };
    const from = origin();
    const { left, top, width, height } = panel.getBoundingClientRect();
    const target = [
      left - from.left + width / 2,
      top - from.top + height / 2,
      width / 2,
      height / 2,
      radius(panel),
    ];
    return { panel, target };
  };

  /** Dessine la partie du décor qui commence en `left`, `top`. */
  const render = (left: number, top: number, width: number, height: number, ratio: number) => {
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    gl.uniform2f(u.res, width, height);
    gl.uniform2f(u.org, left, top);
    gl.uniform1f(u.dpr, ratio);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  /** Dessine une image, `dt` secondes après la précédente. Vrai s'il reste du mouvement. */
  const draw = (dt: number) => {
    const ease = (speed: number) => (still.matches ? 1 : 1 - Math.exp(-dt * speed));
    const { panel, target } = goal();
    let distance = 0;
    const steps = Math.ceil(dt / 0.01); // pas courts : le ressort reste stable et garde sa durée à 5 images par seconde
    lens.forEach((side, i) => {
      if (still.matches) {
        side.x = target[i];
        side.v = 0;
      }
      for (let step = 0; step < steps; step++) {
        side.v += (((target[i] - side.x) * 260 - side.v * 32.5) * dt) / steps;
        side.x += (side.v * dt) / steps;
      }
      distance = Math.max(distance, Math.abs(target[i] - side.x), Math.abs(side.v) * 0.05);
    });
    // 22 px : la plus petite marge du panneau. Le texte apparaît dès qu'il tient dans le verre.
    for (const dialog of dialogs) {
      dialog.toggleAttribute("data-ready", dialog === panel && distance < 22);
    }
    const openGoal = panel ? 1 : 0;
    opened += (openGoal - opened) * ease(13);
    if (Math.abs(openGoal - opened) < 0.003) opened = openGoal;
    const pressGoal = pressed && !panel && !still.matches ? 1 : 0;
    press += (pressGoal - press) * ease(30);
    if (Math.abs(pressGoal - press) < 0.01) press = pressGoal;
    const scale = 1 - 0.02 * press; // comme :active dans globals.css
    hue.forEach((channel, i) => {
      hue[i] += (hues[active][i] - channel) * ease(9);
    });
    // D'une teinte à l'autre, la couleur passe par le blanc.
    const fade = Math.min(1, Math.hypot(...hue.map((c, i) => hues[active][i] - c)) * 1.3);

    const ratio = Math.max(1, Math.min(devicePixelRatio, 2) * quality);
    drawnTop = canvasTop();
    canvas.style.transform = `translateY(${drawnTop}px)`;

    gl.uniform1f(u.open, opened);
    const raised = 2 * (1 - opened);
    gl.uniform4f(
      u.lens,
      lens[0].x,
      lens[1].x,
      (lens[2].x + raised) * scale,
      (lens[3].x + raised) * scale,
    );
    gl.uniform4fv(
      u.panes,
      panes.flatMap(([x, y, w, h], i) =>
        i === active ? [x, y, w * scale, h * scale] : [x, y, w, h],
      ),
    );
    gl.uniform1f(u.lrad, lens[4].x + raised);
    gl.uniform3fv(
      u.hue,
      hue.map((c) => c + (1 - c) * fade),
    );
    gl.uniform1f(u.solid, solid.matches ? 1 : 0);
    gl.uniform1f(u.flow, panel ? 0 : Math.min(Math.hypot(lens[0].v, lens[1].v) / 900, 1));
    drawGround();
    render(0, drawnTop, canvas.clientWidth, canvas.clientHeight, ratio);
    return distance > 0.05 || opened !== openGoal || press !== pressGoal || fade > 0.004;
  };

  const groundChanged = () => !!ground?.offsetWidth && rect(ground).join() !== drawnGround;

  /** Une fois par taille : ce fond reste une image fixe pendant tout le trajet de la scène. */
  const drawGround = () => {
    if (!ground || !groundChanged()) return;
    const [x, y, w, h] = rect(ground);
    drawnGround = [x, y, w, h].join();
    // Sur grand écran, il est vu réduit de moitié : plus de pixels ou des lignes plus fines papilloteraient.
    const wide = container.clientWidth >= 600;
    const ratio = wide ? 1 : Math.min(devicePixelRatio, 2);
    gl.uniform1f(u.thick, wide ? 1 : 0);
    render(x - w, y - h, w * 2, h * 2, ratio);
    ground.width = canvas.width;
    ground.height = canvas.height;
    ground.getContext("2d")?.drawImage(canvas, 0, 0);
  };

  // Rien ne tourne au repos : la boucle s'arrête dès que plus rien ne bouge.
  const tick = (now: number) => {
    const elapsed = Math.max(0, now - last);
    last = now;
    request = draw(Math.min(elapsed / 1000, 0.3)) ? requestAnimationFrame(tick) : 0;
    // Appareil trop lent : moins de pixels, même mouvement.
    slowFrames = elapsed > 40 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 14 && quality > 0.5) {
      quality *= 0.75;
      slowFrames = 0;
    }
  };
  const wake = () => {
    if (request) return;
    last = performance.now();
    request = requestAnimationFrame(tick);
  };

  const fit = () => {
    panes = paneElements.map((element) => [...rect(element), radius(element)]);
    gl.uniform1fv(
      u.radii,
      panes.map((pane) => pane[4]),
    );
    gl.uniform4fv(u.calm, calmElements.flatMap(rect));
    goal().target.forEach((x, i) => {
      lens[i] = { x, v: 0 };
    });
    draw(0);
  };

  // Ouvrir ou fermer un <dialog> change sa taille : l'observateur suffit à lancer le mouvement.
  // Le fond fixe se masque et revient quand on entre dans l'écran : sans changement de taille, rien à refaire.
  const observer = new ResizeObserver((entries) => {
    const targets = entries.map(({ target }) => target);
    if (targets.includes(container) || targets.includes(canvas) || groundChanged()) fit();
    else if (targets.some((target) => target !== ground)) wake();
  });
  const listeners = new AbortController();
  const signal = AbortSignal.any([unmounted, listeners.signal]);
  signal.addEventListener("abort", () => {
    observer.disconnect();
    cancelAnimationFrame(request);
    delete container.dataset.glass;
  });

  container.dataset.glass = "";
  fit();
  for (const element of [container, canvas, ...dialogs]) observer.observe(element);
  if (ground) observer.observe(ground);
  // Pendant le trajet de la scène, le contenu reste épinglé : l'image déjà dessinée suffit.
  const onScroll = () => {
    if (canvasTop() !== drawnTop) wake();
  };
  addEventListener("scroll", onScroll, { passive: true, signal });
  addEventListener("resize", wake, { signal });
  canvas.addEventListener("webglcontextlost", () => listeners.abort(), { signal });
  const release = () => {
    if (!pressed) return;
    pressed = false;
    wake();
  };
  addEventListener("pointerup", release, { signal });
  addEventListener("pointercancel", release, { signal });
  paneElements.forEach((element, i) => {
    const activate = () => {
      active = i;
      wake();
    };
    element.addEventListener("pointerenter", activate, { signal });
    element.addEventListener("focus", activate, { signal });
    element.addEventListener(
      "pointerdown",
      ({ button }) => {
        pressed = button === 0;
        activate();
      },
      { signal },
    );
  });
}
