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
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          return registration?.active?.state;
        }),
      { timeout: 10_000 },
    )
    .toBe("activated");
}

/** AC-010.10: gives this browser context the test server's second built version. */
export async function useSecondVersion(
  context: BrowserContext,
  baseURL: string | undefined,
): Promise<void> {
  await context.addCookies([
    {
      name: "taskapp-test-version",
      value: "2",
      url: baseURL ?? "https://127.0.0.1:4330",
    },
  ]);
}

/** AC-010.10: lets a test keep a thought waiting on the device across a version switch. */
export async function blockTaskPosts(
  context: BrowserContext,
  baseURL: string | undefined,
  blocked: boolean,
): Promise<void> {
  if (!blocked) {
    await context.clearCookies({ name: "taskapp-test-block-tasks" });
    return;
  }
  await context.addCookies([
    {
      name: "taskapp-test-block-tasks",
      value: "1",
      url: baseURL ?? "https://127.0.0.1:4330",
    },
  ]);
}
