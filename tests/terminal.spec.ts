import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// La CI n'a pas de carte graphique : la scène y est lente.
test.describe.configure({ timeout: 90_000 });

const terminal = (page: Page) => page.getByRole("dialog", { name: "Terminal" });
const button = (page: Page) => page.getByRole("button", { name: "Terminal", exact: true });
const input = (page: Page) => page.getByRole("textbox", { name: "Commande" });
const answers = (page: Page) => page.getByRole("log");

/** Sans WebGL : la page est prête tout de suite, et le terminal s'ouvre dans sa fenêtre de verre. */
async function openFlat(page: Page) {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/fr");
  await expect(page.locator("[data-flat]")).toBeAttached();
}

test("« dd » au clavier ouvre le terminal dans l'écran du MacBook", async ({ page }) => {
  // Mouvement réduit : l'appareil se tourne en une image, même sans carte graphique.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/fr");
  await expect(page.locator("[data-part=links][data-ready=true]")).toBeAttached({
    timeout: 60_000,
  });
  // Dans la même tâche : une machine lente dépasserait les 300 ms entre deux frappes.
  const press = (keys: string[], options = {}) =>
    page.evaluate(
      ([keys, options]) => {
        for (const key of keys) {
          for (const type of ["keydown", "keyup"]) {
            const code = `Key${key.toUpperCase()}`;
            document.body.dispatchEvent(
              new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true, ...options }),
            );
          }
        }
      },
      [keys, options] as const,
    );
  await press(["d", "f", "d"]);
  await press(["d", "d"], { metaKey: true });
  await press(["d", "d"], { repeat: true });
  await expect(terminal(page)).toBeHidden();

  await press(["f", "d", "d"]);
  await expect(terminal(page)).toBeVisible();
  await expect(terminal(page)).toHaveAttribute("data-place", "screen");
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue("");
  await input(page).fill("dd off");
  await input(page).press("Enter");
  await expect(answers(page)).toContainText("coupé");
  await input(page).press("Escape");
  await expect(terminal(page)).toBeHidden();
  await press(["f", "d", "d"]);
  await expect(terminal(page)).toBeHidden();
});

test("@webkit le bouton ouvre le terminal, même sans la 3D", async ({ page }) => {
  await openFlat(page);
  await button(page).focus();
  await page.keyboard.press("Enter");
  await expect(input(page)).toBeFocused();
  await expect(answers(page)).toContainText("help");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // La saisie reste du texte.
  await input(page).fill("<img src=x onerror=alert(1)>");
  await input(page).press("Enter");
  await expect(answers(page)).toContainText("<img src=x onerror=alert(1)>");
  await expect(answers(page).locator("img")).toHaveCount(0);

  await input(page).press("Escape");
  await expect(terminal(page)).toBeHidden();
  await expect(button(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await input(page).fill("open stamina");
  await input(page).press("Enter");
  await expect(page).toHaveURL("/fr/projets/stamina");
  await expect(page.getByRole("dialog", { name: "Stamina" })).toBeVisible();
});

test("les réponses jouées s'interrompent avec Entrée, et vont droit à la fin en mouvement réduit", async ({
  page,
}) => {
  await openFlat(page);
  await button(page).click();
  await input(page).fill("run marathon");
  await input(page).press("Enter");
  await expect(answers(page)).toContainText("km 5 :");
  await input(page).press("Enter");
  await expect(answers(page)).toContainText("^C");
  const stopped = await answers(page).textContent();
  await page.waitForTimeout(600);
  expect(await answers(page).textContent()).toBe(stopped);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await input(page).fill("wk update");
  await input(page).press("Enter");
  await expect(answers(page)).toContainText("c'est une blague", { timeout: 1000 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test.describe("au doigt", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 664 } });

  test("la page ne bouge pas derrière le terminal", async ({ page }) => {
    await openFlat(page);
    await button(page).tap();
    await expect(answers(page)).toContainText("help");
    const before = await page.evaluate(() => scrollY);

    /** Le doigt glisse de `dy` pixels : rend vrai si le navigateur a le droit de faire défiler. */
    const drag = (selector: string, dy: number, dx = 0) =>
      page
        .locator(`[data-part=terminal] ${selector}`)
        .first()
        .evaluate(
          (target, [dx, dy]) => {
            const send = (type: string, clientX: number, clientY: number) =>
              target.dispatchEvent(
                new TouchEvent(type, {
                  touches: [new Touch({ identifier: 1, target, clientX, clientY })],
                  bubbles: true,
                  cancelable: true,
                }),
              );
            send("touchstart", 200, 200);
            return send("touchmove", 200 + dx, 200 + dy);
          },
          [dx, dy],
        );
    // Peu de réponses : rien à faire défiler.
    expect(await drag("[role=log]", -40)).toBe(false);
    expect(await drag("form", -40)).toBe(false);
    expect(await drag("ul button", -40)).toBe(false);
    expect(await drag("ul button", 0, -40)).toBe(true);

    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "help" }).last().tap();
    const log = answers(page);
    await expect
      .poll(() => log.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop))
      .toBeLessThan(2);
    // En bas des réponses : vers le haut seulement.
    expect(await drag("[role=log]", 40)).toBe(true);
    expect(await drag("[role=log]", -40)).toBe(false);

    await page.mouse.move(200, 300);
    await page.mouse.wheel(0, 2000);
    expect(await page.evaluate(() => scrollY)).toBe(before);
    await terminal(page).getByRole("button", { name: "Fermer le terminal" }).tap();
    await expect(terminal(page)).toBeHidden();
    expect(await page.evaluate(() => scrollY)).toBe(before);
  });
});
