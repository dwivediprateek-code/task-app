import { defineConfig, devices } from "@playwright/test";

// Locally runs the 2 primary engines (phone WebKit + desktop Chrome) to keep full checks fast
// and avoid saturating RAM. Set PW_ALL_BROWSERS=1 (or CI=true) to run all 4 engines (N-006).
// Served over HTTPS with a throwaway certificate, because the sign-in cookie needs HTTPS.
const allBrowsers = Boolean(process.env["CI"]) || process.env["PW_ALL_BROWSERS"] === "1";

const primaryProjects = [
  { name: "phone", use: { ...devices["iPhone 15"] } },
  {
    name: "desktop",
    use: {
      ...devices["Desktop Chrome"],
      // Chromium refuses a worker from the throwaway test certificate without this flag.
      launchOptions: { args: ["--ignore-certificate-errors"] },
    },
  },
];

const extraProjects = [
  {
    name: "phone-android",
    use: {
      ...devices["Pixel 7"],
      launchOptions: { args: ["--ignore-certificate-errors"] },
    },
  },
  {
    name: "desktop-firefox",
    use: { ...devices["Desktop Firefox"] },
    // Playwright's Firefox doesn't serve a service worker's page offline (checked 2026-12-16).
    testIgnore: /-worker\.spec\.ts$/,
  },
];

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  forbidOnly: true,
  // Retry transient load flakes instead of throwing away a whole suite; flakes are still reported.
  retries: process.env["CI"] ? 2 : 1,
  reporter: [["list"]],
  use: {
    baseURL: "https://127.0.0.1:4330",
    ignoreHTTPSErrors: true,
    trace: "retain-on-failure",
    // Earlier tests don't see the worker; the offline tests allow it through tests/browser/offline.ts.
    serviceWorkers: "block",
  },
  projects: allBrowsers ? [...primaryProjects, ...extraProjects] : primaryProjects,
  webServer: {
    command:
      "vite build --logLevel warn && TASKAPP_VERSION=test-v2 vite build --logLevel warn --outDir ../../dist/web-v2 && node --import tsx tests/browser/server.ts",
    url: "https://127.0.0.1:4330/api/health",
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
