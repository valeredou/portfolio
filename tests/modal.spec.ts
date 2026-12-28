import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { en } from "../src/content/en";
import { fr } from "../src/content/fr";

const sites = [
  { home: "/fr", projects: "/fr/projets", content: fr },
  { home: "/en", projects: "/en/projects", content: en },
] as const;

// Un test à la fois dans ce fichier : dessiné par le processeur, le verre occupe déjà tous les cœurs.
test.describe.configure({ mode: "default" });

/** Impose le verre en se faisant passer pour une carte graphique, ou simule un navigateur sans WebGL. */
async function setGlass(page: Page, enabled: boolean) {
  // Petit écran : dans la CI, c'est le processeur qui dessine.
  await page.setViewportSize({ width: 640, height: 480 });
  await page.addInitScript((enabled) => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type !== "webgl2") return getContext.call(this, type);
      return enabled ? getContext.call(this, type, { antialias: false }) : null;
    } as typeof getContext;
    const { drawArrays, getParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      return name === 0x9246 ? "GPU" : getParameter.call(this, name); // UNMASKED_RENDERER_WEBGL
    };
    Object.assign(window, { draws: 0 });
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      (window as unknown as { draws: number }).draws++;
      drawArrays.apply(this, args);
    };
  }, enabled);
}

const draws = (page: Page) =>
  page.evaluate(() => (window as unknown as { draws: number }).draws) as Promise<number>;

/** Attend que le dessin s'arrête, et rend le nombre d'images dessinées. */
async function settled(page: Page) {
  await expect(page.locator("main [data-glass]")).toHaveCount(1);
  let before = -1;
  await expect
    .poll(
      async () => {
        const now = await draws(page);
        const same = now === before;
        before = now;
        return same;
      },
      { intervals: [300], timeout: 20_000 },
    )
    .toBe(true);
  return before;
}

const tile = (page: Page, name: string) => page.locator("main").getByRole("link", { name });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

for (const glass of [true, false]) {
  test.describe(glass ? "en verre" : "sans WebGL", () => {
    test.beforeEach(({ page }) => setGlass(page, glass));

    // Le verre ne dépend pas de la langue.
    for (const { home, projects, content } of glass ? sites.slice(0, 1) : sites) {
      test(`${home} : au clavier, la modale s'ouvre, garde le focus et le rend`, async ({
        page,
      }) => {
        await page.goto(home);
        await expect(page.locator("main [data-glass]")).toHaveCount(glass ? 1 : 0);
        await tile(page, "Stamina").focus();
        await page.keyboard.press("Enter");

        const modal = dialog(page, "Stamina");
        await expect(modal).toBeVisible();
        await expect(page).toHaveURL(`${projects}/stamina`);
        await expect(page).toHaveTitle("Stamina, Valère Douillé");
        await expect(modal.getByRole("heading", { name: "Stamina" })).toBeFocused();
        for (const text of content.projects.stamina.work) await expect(modal).toContainText(text);

        const focused = new Set<string>();
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press("Tab");
          focused.add(
            await page.evaluate(() => {
              const active = document.activeElement;
              if (!active || active === document.body) return "navigateur";
              return active.closest("dialog") ? active.tagName : `dehors : ${active.outerHTML}`;
            }),
          );
        }
        focused.delete("navigateur"); // le tour passe par la barre d'adresse, jamais par la page
        expect(focused).toContain("BUTTON");
        expect([...focused].filter((element) => element.startsWith("dehors"))).toEqual([]);

        await page.keyboard.press("Escape");
        await expect(modal).toBeHidden();
        await expect(page).toHaveURL(home);
        await expect(page).toHaveTitle(content.title);
        await expect(tile(page, "Stamina")).toBeFocused();
      });

      test(`${home} : aucune erreur axe, modale ouverte`, async ({ page }) => {
        await page.goto(home);
        for (const name of ["Mobility Business", "e-survey"]) {
          await tile(page, name).click();
          await expect(dialog(page, name).getByText(content.projectPage.role)).toBeVisible();
          await expect(page.locator("dialog[open] > div")).toHaveCSS("opacity", "1");
          await expect(page.locator("main section > ul")).toHaveCSS("opacity", "0");
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(page).toHaveURL(home);
        }
      });
    }

    test("le bouton et un clic dehors ferment la modale", async ({ page }) => {
      await page.goto("/fr");
      const modal = dialog(page, "Reconomia");
      await tile(page, "Reconomia").click();
      await modal.getByRole("button", { name: "Fermer" }).click();
      await expect(modal).toBeHidden();
      await expect(page).toHaveURL("/fr");
      await expect(tile(page, "Reconomia")).toBeFocused();

      await tile(page, "Reconomia").click();
      await modal.getByText(fr.projects.reconomia.summary).click();
      await expect(modal).toBeVisible();
      await page.mouse.click(5, 5);
      await expect(modal).toBeHidden();
      await expect(page).toHaveURL("/fr");
    });
  });
}

for (const width of [320, 390, 600, 601, 1440, 1920]) {
  test(`la modale tient dans l'écran à ${width} px`, async ({ page }) => {
    await setGlass(page, false); // même mise en page avec le verre, en plus rapide
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/fr");
    for (const { name } of Object.values(fr.projects)) {
      await tile(page, name).click();
      await expect(dialog(page, name)).toBeInViewport({ ratio: 1 });
      const overflowing = await page.evaluate(() =>
        [...document.querySelectorAll("html, dialog[open], dialog[open] *")]
          .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth)
          .map((e) => e.outerHTML.slice(0, 80)),
      );
      expect(overflowing, name).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL("/fr");
    }
  });
}

test("Retour ferme la modale, Avancer la rouvre, recharger affiche la page projet", async ({
  page,
}) => {
  await page.goto("/fr");
  // Une ancre native crée une entrée d'historique que Next ignore.
  await page.getByRole("navigation").getByRole("link", { name: "Projets" }).click();
  await expect(page).toHaveURL("/fr#projets");
  const modal = dialog(page, "Stamina");
  await tile(page, "Stamina").click();
  await expect(modal).toBeVisible();

  await page.goBack();
  await expect(modal).toBeHidden();
  await expect(page).toHaveURL("/fr#projets");
  await expect(tile(page, "Stamina")).toBeFocused();

  await page.goForward();
  await expect(modal).toBeVisible();
  await expect(page).toHaveURL("/fr/projets/stamina");

  await page.reload();
  await expect(page.locator("h1")).toHaveText(["Stamina"]);
  await expect(page.locator("dialog")).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL("/fr#projets");
  await expect(page.locator("h1")).toHaveText(["Valère Douillé"]);
  await tile(page, "e-survey").click();
  await expect(dialog(page, "e-survey")).toBeVisible();
});

test("Cmd ou Ctrl + clic ouvre la page projet dans un nouvel onglet", async ({ page, context }) => {
  await page.goto("/fr");
  const opened = context.waitForEvent("page");
  await tile(page, "Stamina").click({ modifiers: ["ControlOrMeta"] });
  const tab = await opened;
  await expect(tab).toHaveURL("/fr/projets/stamina");
  await expect(tab.locator("h1")).toHaveText(["Stamina"]);
  await expect(page).toHaveURL("/fr");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("« Un projet similaire ? » mène à Contact sans recharger la page", async ({ page }) => {
  await page.goto("/fr");
  await page.evaluate(() => Object.assign(window, { samePage: true }));
  await tile(page, "Stamina").click();
  await dialog(page, "Stamina").getByRole("link", { name: "Un projet similaire ?" }).press("Enter");
  await expect(page).toHaveURL("/fr#contact");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Parlons de votre projet" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Contact" })).toBeInViewport();
  expect(await page.evaluate(() => "samePage" in window)).toBe(true);
});

test("sans carte graphique, le site garde ses panneaux clairs", async ({ page }) => {
  await page.addInitScript(() => {
    const { getParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      const software = "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)";
      if (name === 0x9246) document.documentElement.dataset.asked = "";
      return name === 0x9246 ? software : getParameter.call(this, name);
    };
  });
  await page.goto("/fr");
  await expect(page.locator("html[data-asked]")).toHaveCount(1);
  await expect(page.locator("main [data-glass]")).toHaveCount(0);
  await expect(page.locator("[data-part=inner] > canvas")).toBeHidden();
});

test("rien n'est dessiné au repos, ni quand la souris bouge dans une case", async ({ page }) => {
  await setGlass(page, true);
  await page.goto("/fr");
  await tile(page, "Stamina").hover();
  const atRest = await settled(page);
  expect(atRest).toBeGreaterThan(0);
  const box = await tile(page, "Stamina").boundingBox();
  if (!box) throw new Error("case introuvable");
  for (let i = 1; i < 10; i++) {
    await page.mouse.move(box.x + (box.width * i) / 10, box.y + (box.height * i) / 10);
  }
  expect(await settled(page)).toBe(atRest);
});

test("mouvement réduit : la modale s'ouvre sans trajet", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await setGlass(page, true);
  await page.goto("/fr");
  const before = await settled(page);
  await tile(page, "Stamina").click();
  await expect(page.locator("dialog[data-ready]")).toBeVisible();
  // Le survol, le focus et l'ouverture : une image chacun, sans étape intermédiaire.
  expect((await settled(page)) - before).toBeLessThanOrEqual(4);
});

type Text = { text: string; color: number[]; x: number; y: number; w: number; h: number };

/** Contraste le plus faible entre chaque texte visible et les pixels dessinés derrière lui. */
async function worstContrast(page: Page) {
  const texts: Text[] = await page.evaluate(() => {
    const root = document.querySelector("dialog[open]") ?? document.body;
    const nav = document.querySelector("nav")?.getBoundingClientRect();
    const bar = document.querySelector("[data-lens]")?.getBoundingClientRect();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found = [];
    while (walker.nextNode()) {
      const { textContent, parentElement } = walker.currentNode;
      if (!textContent?.trim() || !parentElement?.checkVisibility({ opacityProperty: true }))
        continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      for (const r of range.getClientRects()) {
        const underNav =
          nav && !parentElement.closest("nav") && r.top < nav.bottom && r.right > nav.left;
        const underBar =
          bar?.width &&
          !parentElement.closest("[data-part=links]") &&
          r.bottom > bar.top &&
          r.top < bar.bottom &&
          r.right > bar.left &&
          r.left < bar.right;
        const outside = r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.width < 1;
        if (underNav || underBar || outside) continue;
        // Vu de dehors, l'écran de l'appareil découpe le contenu : seul compte le texte qui dépasse.
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!parentElement.contains(hit)) continue;
        const color =
          getComputedStyle(parentElement)
            .color.match(/[\d.]+/g)
            ?.map(Number) ?? [];
        found.push({ text: textContent, color, x: r.x, y: r.y, w: r.width, h: r.height });
      }
    }
    return found;
  });
  expect(texts.length).toBeGreaterThan(0);
  const style = await page.addStyleTag({
    content:
      "* { color: transparent !important; caret-color: transparent; outline: none !important }",
  });
  const png = (await page.screenshot({ scale: "css" })).toString("base64");
  await style.evaluate((element) => (element as Element).remove());
  return page.evaluate(
    async ({ png, texts }) => {
      const image = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${png}`)).blob(),
      );
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
      context.drawImage(image, 0, 0);
      const luminance = ([r, g, b]: ArrayLike<number> & Iterable<number>) => {
        const [lr, lg, lb] = [r, g, b].map((v) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
      };
      let worst = { ratio: 21, text: "" };
      for (const { text, color, x, y, w, h } of texts) {
        const own = luminance(color);
        const { data } = context.getImageData(x, y, Math.ceil(w), Math.ceil(h));
        for (let i = 0; i < data.length; i += 4) {
          const behind = luminance(data.slice(i, i + 3));
          const ratio = (Math.max(own, behind) + 0.05) / (Math.min(own, behind) + 0.05);
          if (ratio < worst.ratio) worst = { ratio, text };
        }
      }
      return worst;
    },
    { png, texts },
  );
}

for (const width of [390, 1440]) {
  test(`contraste d'au moins 4,5 sur le verre et les points à ${width} px`, async ({ page }) => {
    test.setTimeout(180_000);
    await setGlass(page, true);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/fr");
    const check = async (where: string) => {
      await settled(page);
      const { ratio, text } = await worstContrast(page);
      expect(ratio, `${where} : ${text}`).toBeGreaterThanOrEqual(4.5);
    };
    // La scène comprise : le nom et le métier sont alors jugés sur l'appareil.
    await expect(page.locator("[data-on]")).toBeAttached({ timeout: 60_000 });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((y) => scrollTo(0, y), y);
      await check(`défilement ${y}`);
    }
    for (const { name } of Object.values(fr.projects)) {
      await tile(page, name).focus();
      await check(`case ${name}`);
      await tile(page, name).click();
      await expect(page.locator("dialog[data-ready]")).toBeVisible();
      await check(`modale ${name}`);
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL("/fr");
    }
  });
}

test("transparence réduite : le verre devient opaque", async ({ page }) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  await setGlass(page, true);
  await page.goto("/fr");
  await tile(page, "Stamina").click();
  await expect(page.locator("dialog[data-ready]")).toBeVisible();
  await settled(page);
  const { ratio } = await worstContrast(page);
  expect(ratio).toBeGreaterThan(9); // le gris du contexte, #3c4653, sur du blanc
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`une case répond dès l'appui (mouvement : ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/fr");
    const link = tile(page, "Stamina");
    await link.hover();
    await page.mouse.down();
    const still = reducedMotion === "reduce";
    await expect(link).toHaveCSS("scale", still ? "none" : "0.98");
    await expect(link).toHaveCSS("filter", still ? "opacity(0.7)" : "none");
    await page.mouse.up();
    await expect(dialog(page, "Stamina")).toBeVisible();
  });
}

test("contraste renforcé : cases et modale ont un bord net", async ({ page }) => {
  await page.emulateMedia({ contrast: "more" });
  await page.goto("/fr");
  await expect(tile(page, "Stamina")).toHaveCSS("border-top-color", "rgb(11, 15, 20)");
  await expect(tile(page, "Stamina")).toHaveCSS("border-top-style", "solid");
  await tile(page, "Stamina").click();
  await expect(dialog(page, "Stamina")).toHaveCSS("border-top-style", "solid");
});

for (const width of [320, 1280]) {
  test(`texte agrandi à 200 % : rien ne déborde à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/fr", "/en", "/fr/projets/mobility-business"]) {
      await page.goto(path);
      const size = () =>
        page.evaluate(() => Number.parseFloat(getComputedStyle(document.body).fontSize));
      const before = await size();
      await page.addStyleTag({ content: "html { font-size: 200% }" });
      expect(await size()).toBe(before * 2);
      const overflow = await page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        return scrollWidth - clientWidth;
      });
      expect(overflow, path).toBe(0);
    }
  });
}
