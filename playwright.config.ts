import { defineConfig, devices } from "@playwright/test";

// Every test runs on all four. The first two are the devices the spec names, the others are N-006.
// Served over HTTPS with a throwaway certificate, because the sign-in cookie needs HTTPS.
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "https://127.0.0.1:4330",
    ignoreHTTPSErrors: true,
    trace: "retain-on-failure",
    // Earlier tests don't see the worker; the offline tests allow it through tests/browser/offline.ts.
    serviceWorkers: "block",
  },
  projects: [
    { name: "phone", use: { ...devices["iPhone 15"] } },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        // Chromium refuses a worker from the throwaway test certificate without this flag.
        launchOptions: { args: ["--ignore-certificate-errors"] },
      },
    },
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
  ],
  webServer: {
    command:
      "vite build --logLevel warn && TASKAPP_VERSION=test-v2 vite build --logLevel warn --outDir ../../dist/web-v2 && node --import tsx tests/browser/server.ts",
    url: "https://127.0.0.1:4330/api/health",
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
