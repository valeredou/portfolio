import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://localhost:3210";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  // Sert le dernier build : lancer `pnpm build` avant.
  webServer: { command: "pnpm start --port 3210", url: `${baseURL}/fr` },
});
