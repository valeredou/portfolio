import { defineConfig, devices } from "@playwright/test";

// PORT : pour lancer les tests de deux worktrees en même temps.
const port = process.env.PORT ?? "3210";
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL },
  // Sans carte graphique, la CI met parfois plus d'une seconde par image : 5 s ne suffisent pas toujours.
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    // Moteur de Safari, mais ni Safari ni un iPhone : ne remplace pas l'essai sur un vrai appareil.
    { name: "webkit", use: devices["Desktop Safari"], grep: /@webkit/ },
  ],
  // Sert le dernier build : lancer `pnpm build` avant.
  webServer: { command: `pnpm start --port ${port}`, url: `${baseURL}/fr` },
});
