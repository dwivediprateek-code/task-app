import { type BrowserContext, expect, type Page } from "@playwright/test";
import { test } from "./app-test.ts";

/** AC-010.6: a test that needs the service worker opts in before opening a page. */
export function allowServiceWorkers(): void {
  test.use({ serviceWorkers: "allow" });
}

/** AC-010.1, AC-010.6: cuts the connection, so requests fail as they do offline. */
export async function cutConnection(context: BrowserContext): Promise<void> {
  await context.setOffline(true);
}

/** Brings the connection back, so the app can send and refresh. */
export async function restoreConnection(context: BrowserContext): Promise<void> {
  await context.setOffline(false);
}

/** Waits until the page has an active worker with nothing still installing. */
export async function waitForWorker(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return !!registration?.active && !registration.installing;
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return registration?.active?.state;
      }),
    )
    .toBe("activated");
}
