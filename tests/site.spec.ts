import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { en } from "../src/content/en";
import { fr } from "../src/content/fr";

const home = { fr: "/fr", en: "/en" };
const sites = [
  { lang: "fr", content: fr, projects: "/fr/projets", job: "Développeur front-end freelance." },
  { lang: "en", content: en, projects: "/en/projects", job: "Freelance front-end developer." },
] as const;
const slugs = ["mobility-business", "stamina", "reconomia", "e-survey"] as const;
const allPaths = sites.flatMap(({ lang, projects }) => [
  home[lang],
  ...slugs.map((slug) => `${projects}/${slug}`),
]);

test.describe("sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const { lang, content, projects, job } of sites) {
    test(`${home[lang]} sert et affiche tout le contenu`, async ({ page }) => {
      const response = await page.goto(home[lang]);
      const html = (await response?.text()) ?? "";
      expect(html).toContain(`<html lang="${lang}"`);
      // Sans les scripts : le texte doit être dans le HTML, pas seulement dans les données de React.
      expect(html.replace(/<script.*?<\/script>/gs, "")).toContain(job);

      await expect(page).toHaveTitle(content.title);
      await expect(page.locator("h1")).toHaveText(["Valère Douillé"]);
      const text = await page.locator("body").innerText();
      for (const { title } of Object.values(content.sections)) expect(text).toContain(title);
      for (const { name, teaser } of Object.values(content.projects)) {
        expect(text).toContain(name);
        expect(text).toContain(teaser);
      }
      for (const step of content.path) {
        for (const value of Object.values(step)) expect(text).toContain(value);
      }
      for (const value of Object.values(content.contact)) expect(text).toContain(value);
      await expect(page.locator('a[href="mailto:contact@valeredouille.com"]:visible')).toHaveCount(
        2,
      );
    });

    for (const slug of slugs) {
      test(`${projects}/${slug} sert et affiche tout le projet`, async ({ page }) => {
        const project = content.projects[slug];
        const response = await page.goto(`${projects}/${slug}`);
        const html = (await response?.text()) ?? "";
        expect(html).toContain(`<html lang="${lang}"`);
        expect(html.replace(/<script.*?<\/script>/gs, "")).toContain(project.name);

        await expect(page).toHaveTitle(`${project.name}, Valère Douillé`);
        await expect(page.locator("h1")).toHaveText([project.name]);
        const text = await page.locator("main").innerText();
        for (const value of [project.context, project.summary, project.role, ...project.work]) {
          expect(text).toContain(value);
        }
      });
    }
  }
});

for (const path of ["/fr", "/en", "/fr/projets/e-survey", "/en/projects/stamina", "/inconnu"]) {
  test(`${path} : aucune erreur axe`, async ({ page }) => {
    await page.goto(path);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

for (const width of [320, 600, 601, 768, 1920]) {
  test(`aucun débordement horizontal à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of allPaths) {
      await page.goto(path);
      const overflowing = await page.evaluate(() =>
        [...document.querySelectorAll("html, main *")]
          .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth)
          .map((e) => e.outerHTML.slice(0, 80)),
      );
      expect(overflowing, path).toEqual([]);
    }
  });
}

test("/ redirige vers /fr, sans détection de langue ni cookie", async ({ request }) => {
  const response = await request.get("/", {
    maxRedirects: 0,
    headers: { "Accept-Language": "en" },
  });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toBe("/fr");
  expect(response.headers()["set-cookie"]).toBeUndefined();
});

test("chaque langue propose son CV, et l'ancienne adresse mène au nouveau", async ({
  page,
  request,
}) => {
  for (const { lang, content } of sites) {
    await page.goto(home[lang]);
    // Dans la dernière goutte de la scène, puis dans la rubrique Contact.
    const { label, href } = content.cv;
    await expect(page.locator("[data-part=links] a").last()).toHaveAttribute("href", href);
    await expect(page.locator(`a[href="${href}"]`)).toHaveText([label, label]);
    const response = await request.get(content.cv.href);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/pdf");
  }
  expect((await request.get("/images/CV-VD.pdf")).url()).toContain(fr.cv.href);
});

test("une adresse inconnue répond 404", async ({ request }) => {
  for (const path of [
    "/de",
    "/fr/projets/inconnu",
    "/fr/projects/stamina",
    "/en/projets/stamina",
  ]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test("clavier : chaque lien est atteint dans l'ordre, visible et avec un contour", async ({
  page,
}) => {
  // La scène s'installe sur deux pages, et la CI la dessine sans carte graphique.
  test.setTimeout(180_000);
  for (const path of ["/fr", "/en", "/fr/projets/stamina"]) {
    await page.goto(path);
    // Les liens de la scène s'ajoutent à la page une fois l'arrivée jouée.
    const drops = page.locator("[data-part=links] a");
    if (await drops.count()) await expect(drops.first()).toBeVisible({ timeout: 60_000 });
    const links = page.locator("a[href]:visible");
    const count = await links.count();
    expect(count).toBeGreaterThan(5);
    for (let i = 0; i < count; i++) {
      await page.keyboard.press("Tab");
      await expect(links.nth(i)).toBeFocused();
      await expect(links.nth(i)).toBeInViewport({ ratio: 0.9 });
      await expect(links.nth(i)).toHaveCSS("outline-style", "solid");
    }
  }
});

test("clavier : le lien d'évitement mène au contenu", async ({ page }) => {
  await page.goto("/fr");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Aller au contenu" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Tab");
  // Une case, ou une goutte de la scène si elle est déjà là.
  await expect(page.locator("main a:focus")).toBeVisible();
});

for (const { lang, content, projects } of sites) {
  test(`${home[lang]} : le menu mène aux sections, depuis l'accueil et un projet`, async ({
    page,
  }) => {
    for (const path of [home[lang], `${projects}/stamina`]) {
      for (const { id, title } of Object.values(content.sections)) {
        await page.goto(path);
        await page.getByRole("navigation").getByRole("link", { name: title }).press("Enter");
        await expect(page).toHaveURL(`${home[lang]}#${id}`);
        await expect(page.getByRole("heading", { name: title, exact: true })).toBeInViewport();
      }
    }
  });
}

test("le lien de langue mène à la même page dans l'autre langue", async ({ page }) => {
  for (const [from, to] of [
    ["/fr", "/en"],
    ["/fr/projets/stamina", "/en/projects/stamina"],
  ]) {
    await page.goto(from);
    await page.getByRole("link", { name: "English" }).press("Enter");
    await expect(page).toHaveURL(to);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("link", { name: "français" }).press("Enter");
    await expect(page).toHaveURL(from);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  }
});
