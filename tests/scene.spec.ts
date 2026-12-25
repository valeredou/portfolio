import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// Page d'essai de l'étape 1 ; ces tests viseront l'accueil à l'intégration.
const path = "/fr/essai-scene";
const sizes = {
  MacBook: { width: 1280, height: 800 },
  iPhone: { width: 390, height: 760 },
};

// La CI n'a pas de carte graphique : le dessin y est lent.
test.describe.configure({ timeout: 90_000 });

const title = (page: Page) => page.getByRole("heading", { level: 1, name: "Valère Douillé" });
const job = (page: Page) => page.getByText("Développeur front-end freelance.");
const firstBlock = (page: Page) => page.getByRole("link", { name: "Bloc 1" });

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
    const counter = window as unknown as { draws: number };
    counter.draws = 0;
    for (const method of ["drawArrays", "drawElements"] as const) {
      const draw = WebGL2RenderingContext.prototype[method] as (...args: number[]) => void;
      WebGL2RenderingContext.prototype[method] = function (this: unknown, ...args: number[]) {
        counter.draws++;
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
    await expect(page.locator("canvas")).toHaveCount(0);
    const gap = await page.locator("[data-part=hero]").boundingBox();
    expect(gap?.height).toBeLessThan(500);
    await expect(firstBlock(page)).toBeVisible();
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
      await page.route("**/*.glb", async (route) => {
        await held;
        await route.continue();
      });
      await page.goto(path);
      await expect(title(page)).toBeInViewport({ ratio: 1 });
      await expect(job(page)).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("link", { name: "Projets" })).toBeInViewport({ ratio: 1 });
      const before = await center(page);

      const start = center(page, true);
      release();
      const { x, y } = await start;
      expect(Math.hypot(x - before.x, y - before.y)).toBeLessThan(1);

      // Ensuite il ne fait que s'incliner sur place.
      await settle(page);
      const after = await center(page);
      expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(4);
      await expect(job(page)).toBeInViewport({ ratio: 1 });
    });

    test("rien n'est dessiné au repos ni à l'intérieur, et la fin du trajet tombe pile", async ({
      page,
    }) => {
      await page.goto(path);
      await settle(page);
      const end = Math.ceil(await runway(page));

      await scrollPage(page, end - 1);
      await settle(page);
      const justBefore = await firstBlock(page).boundingBox();
      await scrollPage(page, end);
      await settle(page);
      const inside = await firstBlock(page).boundingBox();
      if (!justBefore || !inside) throw new Error("bloc invisible");
      for (const side of ["x", "y", "width", "height"] as const) {
        expect(Math.abs(justBefore[side] - inside[side])).toBeLessThan(1.5);
      }

      const count = await draws(page);
      await scrollPage(page, end + 200);
      await settle(page);
      expect(await draws(page)).toBe(count);
      // Défilement normal : 200 px demandés, 200 px parcourus.
      const after = await firstBlock(page).boundingBox();
      expect(inside.y - (after?.y ?? 0)).toBeCloseTo(200, 0);
    });

    test("le menu et le clavier font entrer dans l'écran", async ({ page, browserName }) => {
      await page.goto(path);
      await settle(page);
      await page.getByRole("link", { name: "Parcours" }).click();
      await expect(page.getByRole("heading", { name: "Parcours" })).toBeInViewport({ ratio: 1 });
      await stopped(page);
      expect(await page.evaluate(() => scrollY)).toBeGreaterThanOrEqual(await runway(page));

      await scrollPage(page, 0);
      await settle(page);
      await page.getByRole("link", { name: "Contact" }).focus();
      // Dans Safari, Tab ne passe par les liens qu'avec Option.
      await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
      await expect(firstBlock(page)).toBeFocused();
      await expect(firstBlock(page)).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => scrollY)).toBeGreaterThanOrEqual(await runway(page));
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
      await expect(firstBlock(page)).toBeInViewport();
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
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 664 });
  await settle(page);
  await page.setViewportSize({ width: 740, height: 340 });
  await expect(page.locator("canvas")).toHaveCount(0);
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
  await expect(page.locator("canvas")).toHaveCount(0);

  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.reload();
  await expect(page.locator("[data-flat]")).toBeAttached();
  await expect(title(page)).toBeInViewport();
  await firstBlock(page).scrollIntoViewIfNeeded();
  await expect(firstBlock(page)).toBeInViewport();
});

test("contexte WebGL perdu : la scène revient, la page ne bouge pas", async ({ page }) => {
  await page.goto(path);
  await settle(page);
  const end = Math.ceil(await runway(page));
  await scrollPage(page, end + 100);
  await settle(page);
  const before = await firstBlock(page).boundingBox();
  const lost = await page.locator("canvas").elementHandle();
  await lost?.evaluate((canvas) => {
    (canvas as HTMLCanvasElement)
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
  });
  await expect.poll(() => lost?.evaluate((canvas) => canvas.isConnected)).toBe(false);
  await expect(page.locator("[data-on]")).toBeAttached({ timeout: 30_000 });
  expect(await firstBlock(page).boundingBox()).toEqual(before);
});

test("accessibilité : canvas cachés, aucune violation axe, page d'essai non indexée", async ({
  page,
}) => {
  await page.goto(path);
  await settle(page);
  await expect(page.locator('[aria-hidden="true"] canvas')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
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
