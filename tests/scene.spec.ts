import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const path = "/fr";
const sizes = {
  MacBook: { width: 1280, height: 800 },
  iPhone: { width: 390, height: 760 },
};

// La CI n'a pas de carte graphique : le dessin y est lent.
test.describe.configure({ timeout: 90_000 });

const title = (page: Page) => page.getByRole("heading", { level: 1, name: "Valère Douillé" });
const job = (page: Page) => page.getByText("Développeur front-end freelance.");
const firstTile = (page: Page) => page.getByRole("link", { name: "Mobility Business" });
const menu = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name });
const sceneCanvas = (page: Page) => page.locator("[data-part=stage] canvas");

const dropLinks = (page: Page) => page.locator("[data-part=links] a");

const runway = (page: Page) =>
  page.locator("[data-part=hero]").evaluate((hero) => hero.getBoundingClientRect().height);
const scrollPage = (page: Page, top: number) =>
  page.evaluate((top) => scrollTo({ top, behavior: "instant" }), top);
const draws = (page: Page) => page.evaluate(() => (window as unknown as { draws: number }).draws);

/**
 * Place du nom, mesurée sur une lettre du milieu : le cadre entier d'un texte incliné se décale avec sa largeur,
 * donc avec la police de la machine. `firstFrame` : attend la première image de la scène, rendue lente à venir.
 */
const center = (page: Page, firstFrame = false) =>
  title(page).evaluate(async (name, wait) => {
    if (wait) {
      const root = document.querySelector("[data-part=stage]")?.parentElement as HTMLElement;
      const change = (element: Element, attribute: string) =>
        new Promise<void>((resolve) => {
          const observer = new MutationObserver(() => {
            observer.disconnect();
            resolve();
          });
          observer.observe(element, { attributeFilter: [attribute] });
        });
      const placed = change(name.parentElement as HTMLElement, "style");
      await change(root, "data-on");
      const start = performance.now();
      while (performance.now() - start < 2000);
      await placed;
    }
    const text = name.firstChild as Text;
    const letter = document.createRange();
    letter.setStart(text, text.length / 2);
    letter.setEnd(text, text.length / 2 + 1);
    const { x, y, width, height } = letter.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  }, firstFrame);

/** Attend la fin du défilement doux (globals.css). */
async function stopped(page: Page) {
  await expect(async () => {
    const [before, after] = await page.evaluate(async () => {
      const start = scrollY;
      for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
      return [start, scrollY];
    });
    expect(after).toBe(before);
  }).toPass({ timeout: 30_000 });
}

/** Attend que la scène soit installée et que plus rien ne se dessine. */
async function settle(page: Page) {
  await expect(page.locator("[data-on]")).toBeAttached({ timeout: 30_000 });
  await expect(async () => {
    const before = await draws(page);
    // Cinq images et non une durée : sans carte graphique, une seule image peut prendre une demi-seconde.
    await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    });
    expect(before).toBeGreaterThan(0);
    expect(await draws(page)).toBe(before);
  }).toPass({ timeout: 60_000 });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const counter = window as unknown as { draws: number; glassDraws: number };
    counter.draws = 0;
    counter.glassDraws = 0;
    for (const method of ["drawArrays", "drawElements"] as const) {
      const draw = WebGL2RenderingContext.prototype[method] as (...args: number[]) => void;
      WebGL2RenderingContext.prototype[method] = function (
        this: WebGL2RenderingContext,
        ...args: number[]
      ) {
        const inScene = (this.canvas as HTMLCanvasElement).closest("[data-part=stage]");
        counter[inScene ? "draws" : "glassDraws"]++;
        draw.apply(this, args);
      };
    }
  });
});

test.describe("sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("la page est complète, sans emplacement vide", async ({ page }) => {
    await page.goto(path);
    await expect(title(page)).toBeInViewport();
    await expect(job(page)).toBeInViewport();
    await expect(sceneCanvas(page)).toHaveCount(0);
    const gap = await page.locator("[data-part=hero]").boundingBox();
    expect(gap?.height).toBeLessThan(500);
    await expect(firstTile(page)).toBeVisible();
  });
});

for (const [device, viewport] of Object.entries(sizes)) {
  test.describe(device, () => {
    test.use({ viewport });

    test("le nom, le métier et le menu n'attendent pas la 3D, et le nom ne saute pas", async ({
      page,
    }) => {
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let downloads = 0;
      await page.route("**/*.glb", async (route) => {
        downloads++;
        await held;
        await route.continue();
      });
      await page.goto(path);
      await expect(title(page)).toBeInViewport({ ratio: 1 });
      const waiting = await title(page).boundingBox();
      const jobBefore = await job(page).boundingBox();
      await expect(job(page)).toBeInViewport({ ratio: 1 });
      await expect(menu(page, "Projets")).toBeInViewport({ ratio: 1 });
      const before = await center(page);

      const start = center(page, true);
      release();
      const { x, y } = await start;
      expect(Math.hypot(x - before.x, y - before.y)).toBeLessThan(1);

      await settle(page);
      // Le nom s'est posé dans l'écran de l'appareil, plus petit ; le métier n'a pas bougé.
      const landed = await title(page).boundingBox();
      if (!waiting || !landed) throw new Error("nom invisible");
      expect(landed.width).toBeLessThan(waiting.width * 0.9);
      expect(await job(page).boundingBox()).toEqual(jobBefore);
      await expect(job(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator("[data-part=lead]")).toHaveCSS("opacity", "1");
      await expect(page.locator("[data-part=paper]")).toHaveCSS("opacity", "0");
      // L'intérieur attend le départ : son fond couvrirait les gouttes. L'écran 3D dessine les mêmes points.
      await expect(page.locator("[data-part=inner]")).toHaveCSS("opacity", "0");
      expect(downloads).toBe(1);
    });

    test("défiler pendant l'arrivée mène normalement aux rubriques", async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("[data-on]")).toBeAttached({ timeout: 30_000 });
      await scrollPage(page, Math.ceil(await runway(page)));
      await settle(page);
      await expect(page.locator("[data-part=stage]")).toHaveCSS("visibility", "hidden");
      await expect(page.locator("[data-part=inner]")).toHaveCSS("transform", "none");
      await expect(page.locator("[data-part=inner]")).toHaveCSS("opacity", "1");
      await expect(firstTile(page)).toBeInViewport();
    });

    test("rien n'est dessiné au repos ni à l'intérieur, et la fin du trajet tombe pile", async ({
      page,
    }) => {
      await page.goto(path);
      await settle(page);
      const end = Math.ceil(await runway(page));

      await scrollPage(page, end - 1);
      await settle(page);
      const justBefore = await firstTile(page).boundingBox();
      await scrollPage(page, end);
      await settle(page);
      const inside = await firstTile(page).boundingBox();
      if (!justBefore || !inside) throw new Error("case invisible");
      for (const side of ["x", "y", "width", "height"] as const) {
        expect(Math.abs(justBefore[side] - inside[side])).toBeLessThan(1.5);
      }

      const count = await draws(page);
      await scrollPage(page, end + 200);
      await settle(page);
      expect(await draws(page)).toBe(count);
      // Défilement normal : 200 px demandés, 200 px parcourus.
      const after = await firstTile(page).boundingBox();
      expect(inside.y - (after?.y ?? 0)).toBeCloseTo(200, 0);
    });

    test("le menu et le clavier font entrer dans l'écran", async ({ page, browserName }) => {
      await page.goto(path);
      await settle(page);
      await menu(page, "Parcours").click();
      await expect(page.getByRole("heading", { name: "Parcours" })).toBeInViewport({ ratio: 1 });
      await stopped(page);
      expect(await page.evaluate(() => scrollY)).toBeGreaterThanOrEqual(await runway(page));

      await scrollPage(page, 0);
      await settle(page);
      await dropLinks(page).last().focus();
      // Dans Safari, Tab ne passe par les liens qu'avec Option.
      await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
      await expect(firstTile(page)).toBeFocused();
      await expect(firstTile(page)).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => scrollY)).toBeGreaterThanOrEqual(await runway(page));
    });

    test("les gouttes sont de vrais liens, puis une barre qui ne quitte plus la page", async ({
      page,
    }) => {
      const reachable = () =>
        dropLinks(page).evaluateAll((links) =>
          links.map((link) => {
            const { x, y, width, height } = link.getBoundingClientRect();
            const hit = document.elementFromPoint(x + width / 2, y + height / 2);
            return Math.min(width, height) >= 44 && link.contains(hit);
          }),
        );
      const all = [true, true, true, true];
      await page.goto(path);
      await expect(dropLinks(page).first()).toBeHidden();
      await settle(page);
      for (const [i, name] of ["GitHub", "LinkedIn", "E-mail", "Parcours"].entries()) {
        await expect(dropLinks(page).nth(i)).toHaveAccessibleName(name);
      }
      expect(await reachable()).toEqual(all);

      const end = await runway(page);
      for (const part of [0.05, 0.3, 0.6, 0.8, 1, 9]) {
        await scrollPage(page, end * part);
        await settle(page);
        expect(await reachable(), `à ${part * 100} %`).toEqual(all);
      }
      // Alignés au milieu de la fenêtre.
      const boxes = await Promise.all([0, 3].map((i) => dropLinks(page).nth(i).boundingBox()));
      expect(boxes[0]?.y).toBe(boxes[1]?.y);
      const center = ((boxes[0]?.x ?? 0) + (boxes[1]?.x ?? 0) + 48) / 2;
      expect(Math.abs(center - viewport.width / 2)).toBeLessThan(1);

      await scrollPage(page, 0);
      await settle(page);
      await dropLinks(page).last().click();
      await expect(page.getByRole("heading", { name: "Parcours" })).toBeInViewport({ ratio: 1 });
    });

    test("le nom posé sur l'écran 3D se sélectionne", async ({ page }) => {
      await page.goto(path);
      await settle(page);
      const { x, y } = await center(page);
      await page.mouse.dblclick(x + 20, y);
      expect(await page.evaluate(() => getSelection()?.toString().trim())).toBe("Douillé");
    });

    test("mouvement réduit : dehors puis dedans, sans trajet", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await settle(page);
      const end = await runway(page);
      const outside = await center(page);
      await scrollPage(page, end * 0.45);
      await settle(page);
      const still = await center(page);
      expect(still.x).toBeCloseTo(outside.x, 1);
      expect(still.y).toBeCloseTo(outside.y, 1);
      await scrollPage(page, end * 0.55);
      await settle(page);
      await expect(page.locator("[data-part=stage]")).toHaveCSS("visibility", "hidden");
      await expect(firstTile(page)).toBeInViewport();
    });
  });
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 664 },
]) {
  test.describe(`iPhone droit, ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport });

    test("ni rotation, ni nom ou menu caché par l'encoche, du début à la fin", async ({ page }) => {
      await page.goto(path);
      await settle(page);
      await expect(title(page)).toBeInViewport({ ratio: 1 });
      await expect(job(page)).toBeInViewport({ ratio: 1 });
      const end = await runway(page);
      for (const part of [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 0.95]) {
        await scrollPage(page, end * part);
        await settle(page);
        const seen = await page.evaluate(() => {
          const find = (name: string) =>
            document.querySelector(`[data-part=${name}]`) as HTMLElement;
          const notch = find("notch").firstElementChild as HTMLElement;
          const name = document.querySelector("h1") as HTMLElement;
          notch.style.pointerEvents = "auto";
          const { m11, m12, m14, m21, m22, m24 } = new DOMMatrix(find("inner").style.transform);
          return {
            turned: [m12, m14, m21, m24].some((value) => Math.abs(value) > 1e-6) || m11 !== m22,
            nameHidden:
              Number(find("name").style.opacity) > 0 &&
              name.getBoundingClientRect().top < notch.getBoundingClientRect().bottom,
            menuHidden: [...document.querySelectorAll("nav a")].some((link) => {
              const { x, y, width, height } = link.getBoundingClientRect();
              return document.elementFromPoint(x + width / 2, y + height / 2) !== link;
            }),
            // Écran aussi large que la page : le contenu le remplit sans changer de mise en page.
            spare: find("wall").offsetWidth / innerWidth - 1,
          };
        });
        expect(seen, `à ${part * 100} %`).toMatchObject({
          turned: false,
          nameHidden: false,
          menuHidden: false,
        });
        expect(seen.spare).toBeLessThan(0.05);
      }
    });
  });
}

test("téléphone couché : la page à plat, puis la scène une fois redressé", async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 340 });
  await page.goto(path);
  await expect(title(page)).toBeInViewport({ ratio: 1 });
  await expect(job(page)).toBeInViewport({ ratio: 1 });
  await expect(sceneCanvas(page)).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 664 });
  await settle(page);
  await expect(dropLinks(page).first()).toBeVisible();
  await page.setViewportSize({ width: 740, height: 340 });
  await expect(sceneCanvas(page)).toHaveCount(0);
  await expect(dropLinks(page).first()).toBeHidden();
  await expect(title(page)).toBeInViewport({ ratio: 1 });
});

test("machine lente : la scène rejoint la page en quelques images", async ({ page }) => {
  await page.goto(path);
  await settle(page);
  const end = Math.ceil(await runway(page));
  const frames = await page.evaluate(async (top) => {
    const stage = document.querySelector("[data-part=stage]") as HTMLElement;
    scrollTo({ top, behavior: "instant" });
    for (let count = 1; count < 60; count++) {
      await new Promise(requestAnimationFrame);
      const start = performance.now();
      while (performance.now() - start < 300);
      if (stage.style.visibility === "hidden") return count;
    }
    return 60;
  }, end);
  expect(frames).toBeLessThanOrEqual(6);
});

test("une adresse avec ancre ouvre la rubrique, avant et après l'arrivée de la scène", async ({
  page,
}) => {
  await page.goto(`${path}#contact`);
  const heading = page.getByRole("heading", { name: "Contact" });
  await expect(heading).toBeInViewport();
  await stopped(page);
  const before = await heading.boundingBox();
  await expect(page.locator("[data-on]")).toBeAttached({ timeout: 30_000 });
  expect(await heading.boundingBox()).toEqual(before);
});

test("sans WebGL ou sans modèle, la page reste complète", async ({ page }) => {
  await page.route("**/*.glb", (route) => route.abort());
  await page.goto(path);
  await expect(page.locator("[data-flat]")).toBeAttached({ timeout: 30_000 });
  await expect(title(page)).toBeInViewport();
  await expect(sceneCanvas(page)).toHaveCount(0);

  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await expect(page.locator("[data-flat]")).toBeAttached();
  await expect(title(page)).toBeInViewport();
  await firstTile(page).scrollIntoViewIfNeeded();
  await expect(firstTile(page)).toBeInViewport();
});

test("contexte WebGL perdu : la scène revient, la page ne bouge pas", async ({ page }) => {
  await page.goto(path);
  await settle(page);
  const end = Math.ceil(await runway(page));
  await scrollPage(page, end + 100);
  await settle(page);
  const before = await firstTile(page).boundingBox();
  const lost = await sceneCanvas(page).elementHandle();
  await lost?.evaluate((canvas) => {
    (canvas as HTMLCanvasElement)
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
  });
  await expect.poll(() => lost?.evaluate((canvas) => canvas.isConnected)).toBe(false);
  await expect(page.locator("[data-on]")).toBeAttached({ timeout: 30_000 });
  expect(await firstTile(page).boundingBox()).toEqual(before);
});

test("accessibilité : canvas cachés, aucune violation axe, dehors et dedans", async ({ page }) => {
  await page.goto(path);
  await settle(page);
  await expect(sceneCanvas(page)).toHaveCount(1);
  const exposed = "canvas:not([aria-hidden=true], [aria-hidden=true] *)";
  await expect(page.locator(exposed)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await scrollPage(page, Math.ceil(await runway(page)));
  await settle(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("le contenu change de hauteur : le nom ne bouge pas, pas même une image", async ({ page }) => {
  await page.goto(path);
  await settle(page);
  const shift = await title(page).evaluate(async (name) => {
    const inner = document.querySelector("[data-part=inner]") as HTMLElement;
    const before = name.getBoundingClientRect();
    let worst = 0;
    // Créé après celui de la scène, donc appelé après lui : c'est ce que le navigateur va peindre.
    const observer = new ResizeObserver(() => {
      const now = name.getBoundingClientRect();
      worst = Math.max(worst, Math.abs(now.x - before.x), Math.abs(now.width - before.width));
    });
    observer.observe(inner);
    for (let i = 0; i < 3; i++) {
      inner.append(document.createElement("p"), "Une ligne de plus");
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    }
    observer.disconnect();
    return worst;
  });
  expect(shift).toBeLessThan(0.5);
});

test("défilement léger : le fond de l'écran et l'encoche gardent taille et place", async ({
  page,
}) => {
  await page.goto(path);
  await settle(page);
  const end = await runway(page);
  // Safari repeint tout le calque dès que ce fond change, ou si l'élément épinglé porte lui-même le contenu.
  const backgrounds = new Set<string>();
  for (const part of [0, 0.2, 0.4, 0.6, 0.8]) {
    await scrollPage(page, end * part);
    await settle(page);
    const parts = page.locator("[data-part=wall], [data-part=notch] > div");
    backgrounds.add(await parts.evaluateAll((all) => all.map((e) => e.style.cssText).join()));
  }
  expect(backgrounds.size).toBe(1);
  await expect(page.locator("[data-part=inner]")).not.toHaveCSS("position", "sticky");
});

for (const [lang, by] of [
  ["fr", "par"],
  ["en", "by"],
]) {
  test(`/${lang} : la scène s'installe et les modèles 3D sont crédités`, async ({ page }) => {
    await page.goto(`/${lang}`);
    await settle(page);
    await expect(title(page)).toBeInViewport({ ratio: 1 });
    const credits = page.getByText("CC BY 4.0").locator("xpath=ancestor-or-self::p");
    await expect(credits).toContainText(`MacBook Pro PROLED XDR ${by} Ranguel`);
    await expect(credits).toContainText(`iPhone 12 Pro ${by} DatSketch`);
    await expect(credits.locator('a[href^="https://sketchfab.com/3d-models/"]')).toHaveCount(2);
  });
}

for (const [device, viewport] of Object.entries(sizes)) {
  test(`${device} : viser une rubrique fait entrer jusqu'au bout`, async ({ page }) => {
    // Hauteur impaire : 150svh tombe entre deux pixels.
    await page.setViewportSize({ ...viewport, height: viewport.height + 1 });
    await page.goto(path);
    await settle(page);
    for (const name of ["Projets", "Parcours", "Contact"]) {
      await scrollPage(page, 0);
      await settle(page);
      await menu(page, name).click();
      await stopped(page);
      await settle(page);
      await expect(page.locator("[data-part=stage]")).toHaveCSS("visibility", "hidden");
      const heading = await page.getByRole("heading", { name, exact: true }).boundingBox();
      const nav = await page.getByRole("navigation").boundingBox();
      expect(heading?.y).toBeGreaterThan((nav?.y ?? 0) + (nav?.height ?? 0));
    }
  });
}

test("modale ouverte d'un clic pendant le trajet : on entre, et le focus revient à la case", async ({
  page,
}) => {
  await page.goto(path);
  await settle(page);
  await scrollPage(page, (await runway(page)) * 0.7);
  await settle(page);
  const box = await firstTile(page).boundingBox();
  if (!box) throw new Error("case invisible");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole("dialog", { name: "Mobility Business" })).toBeInViewport({
    ratio: 1,
  });
  await expect(page.locator("[data-part=inner]")).toHaveCSS("transform", "none");
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeGreaterThanOrEqual(Math.floor(await runway(page)));
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(path);
  await expect(firstTile(page)).toBeFocused();
});

test("le verre n'est pas redessiné pendant le trajet, et l'est à l'intérieur", async ({ page }) => {
  // Petit écran, et verre imposé en se faisant passer pour une carte graphique : dans la CI, c'est le processeur.
  await page.setViewportSize({ width: 640, height: 520 });
  await page.addInitScript(() => {
    const { getParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      return name === 0x9246 ? "GPU" : getParameter.call(this, name); // UNMASKED_RENDERER_WEBGL
    };
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: object,
    ) {
      return getContext.call(this, type, { ...options, failIfMajorPerformanceCaveat: false });
    } as typeof getContext;
  });
  const glassDraws = () =>
    page.evaluate(() => (window as unknown as { glassDraws: number }).glassDraws);
  await page.goto(path);
  await expect(page.locator("[data-part=inner][data-glass]")).toBeAttached({ timeout: 30_000 });
  await settle(page);
  const before = await glassDraws();
  expect(before).toBeGreaterThan(0);
  const end = Math.ceil(await runway(page));
  for (const part of [0.2, 0.5, 0.8, 0.95, 0.5, 0]) {
    await scrollPage(page, end * part);
    await settle(page);
  }
  expect(await glassDraws()).toBe(before);
  // Le fond fixe derrière le nom est bien dessiné, pas seulement réservé.
  const painted = await page.locator("canvas[data-ground]").evaluate((canvas) => {
    const { width, height } = canvas as HTMLCanvasElement;
    const context = (canvas as HTMLCanvasElement).getContext("2d");
    return context?.getImageData(width / 2, height / 4, 1, 1).data[3];
  });
  expect(painted).toBe(255);
  await scrollPage(page, end + 300);
  await settle(page);
  expect(await glassDraws()).toBeGreaterThan(before);
});

/** Sans carte graphique, une image dure plus que le défilement du menu : la scène tourne donc sans dessiner. */
const stopDrawing = (page: Page) =>
  page.evaluate(() => {
    for (const method of ["drawArrays", "drawElements", "clear", "blitFramebuffer"] as const) {
      WebGL2RenderingContext.prototype[method] = () => {};
    }
    WebGL2RenderingContext.prototype.generateMipmap = () => {};
  });

/** Suit la page depuis le prochain clic : places successives, et images où l'appareil aurait disparu. */
const follow = (page: Page, during: number) =>
  page.evaluate(
    (during) =>
      new Promise<{ places: number[]; flat: number; lasted: number }>((resolve) => {
        const root = document.querySelector("[data-on]") as HTMLElement;
        const start = () => {
          const began = performance.now();
          const seen = { places: [scrollY], flat: 0, lasted: 0 };
          const frame = () => {
            const elapsed = performance.now() - began;
            if (!("on" in root.dataset)) seen.flat++;
            if (scrollY !== seen.places.at(-1)) {
              seen.places.push(scrollY);
              seen.lasted = elapsed;
            }
            if (elapsed < during) requestAnimationFrame(frame);
            else resolve(seen);
          };
          requestAnimationFrame(frame);
        };
        addEventListener("click", start, { once: true });
      }),
    during,
  );

test("le menu défile visiblement jusqu'à la rubrique, sans faire disparaître l'appareil", async ({
  page,
}) => {
  await page.goto(path);
  await settle(page);
  await stopDrawing(page);
  const seen = follow(page, 4000);
  await menu(page, "Projets").click();
  const { places, flat, lasted } = await seen;
  await expect(page).toHaveURL(`${path}#projets`);
  expect(flat).toBe(0);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
  expect(places.length).toBeGreaterThan(3);
  expect(lasted).toBeGreaterThan(700);
  // Le clavier repart de la rubrique, pas du menu.
  await page.keyboard.press(test.info().project.name === "webkit" ? "Alt+Tab" : "Tab");
  await expect(firstTile(page)).toBeFocused();
});

test("la molette arrête le défilement du menu, une touche le termine", async ({ page }) => {
  await page.goto(path);
  await settle(page);
  await stopDrawing(page);
  await page.evaluate(() =>
    addEventListener("scroll", function turnWheel() {
      if (scrollY === 0) return;
      removeEventListener("scroll", turnWheel);
      dispatchEvent(new WheelEvent("wheel"));
    }),
  );
  await menu(page, "Contact").click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await stopped(page);
  await expect(page).toHaveURL(path);
  await expect(page.getByRole("heading", { name: "Contact" })).not.toBeInViewport();

  await menu(page, "Contact").click();
  await page.keyboard.press("Shift");
  await expect(page).toHaveURL(`${path}#contact`);
  await expect(page.getByRole("heading", { name: "Contact" })).toBeInViewport({ ratio: 1 });
});

test("mouvement réduit : le menu mène à la rubrique sans défilement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(path);
  await settle(page);
  const seen = follow(page, 1500);
  await menu(page, "Contact").click();
  expect((await seen).places.length).toBe(2);
  await expect(page).toHaveURL(`${path}#contact`);
  await expect(page.getByRole("heading", { name: "Contact" })).toBeInViewport({ ratio: 1 });
});
