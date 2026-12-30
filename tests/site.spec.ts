import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { en } from "../src/content/en";
import { fr } from "../src/content/fr";

for (const path of ["/en/projects/stamina", "/fr/projets/e-survey", "/inconnu"]) {
  test(`${path} : aucune erreur axe`, async ({ page }) => {
    await page.goto(path);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

for (const width of [320, 601, 1920]) {
  test(`aucun débordement horizontal à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/fr", "/en", "/fr/projets/e-survey", "/en/projects/stamina"]) {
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

test("les deux CV sont servis en PDF et l’ancienne adresse redirige", async ({ request }) => {
  for (const content of [fr, en]) {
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

test("clavier : chaque lien et le bouton du terminal sont atteints dans l'ordre, visible et avec un contour", async ({
  page,
}) => {
  // La scène s'installe sur l’accueil, et la CI la dessine sans carte graphique.
  test.setTimeout(180_000);
  for (const path of ["/fr", "/fr/projets/stamina"]) {
    await page.goto(path);
    // Les liens de la scène s'ajoutent à la page une fois l'arrivée jouée.
    const drops = page.locator("[data-part=links] a");
    if (await drops.count()) await expect(drops.first()).toBeVisible({ timeout: 60_000 });
    const links = page.locator("a[href]:visible, button[aria-haspopup=dialog]");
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
  // Le bouton du terminal, ou une goutte de la scène si elle est déjà là.
  await expect(page.locator("main :is(a, button):focus")).toBeVisible();
});
