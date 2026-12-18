import { defineConfig } from "@playwright/test";

// Asking for the INP spec by name runs just that spec; the full suite makes it wait for everything else.
const INP_ONLY = process.argv.some((a) => a.includes("cart-inp"));
const PORT = Number(process.env.E2E_PORT ?? 3100); // parallel worktrees pick their own port

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: `http://localhost:${PORT}` },
  // The INP budget test runs last and alone (projects wait for their dependencies), so CPU throttling measures the app, not the suite load.
  projects: [
    { name: "desktop", testIgnore: /cart-inp\.spec/, use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", testIgnore: /cart-inp\.spec/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "inp-desktop", testMatch: /cart-inp\.spec/, dependencies: INP_ONLY ? [] : ["desktop", "mobile"], use: { viewport: { width: 1440, height: 900 } } },
    { name: "inp-mobile", testMatch: /cart-inp\.spec/, dependencies: ["inp-desktop"], use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: { E2E: "1" },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
