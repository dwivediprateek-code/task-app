import { expect, test } from "./app-test.ts";
import { allowServiceWorkers, blockTaskPosts, useSecondVersion, waitForWorker } from "./offline.ts";
import { catchByRequest, signUpByHand } from "./setup.ts";

allowServiceWorkers();

async function waitControlled(page: import("@playwright/test").Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10_000 })
    .toBe(true);
}

async function waitForWaitingWorker(page: import("@playwright/test").Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          return registration?.waiting?.state ?? null;
        }),
      { timeout: 15_000 },
    )
    .toBe("installed");
}

/** Coming back to the front, as switching tabs or apps does. */
async function comeToFront(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

async function pageVersion(page: import("@playwright/test").Page): Promise<string | undefined> {
  return page.evaluate(() => window.__APP_VERSION__);
}

test("AC-010.10 a clean tab switches to the new whole version on its own, never mixes files, and sends waiting thoughts after", async ({
  page,
  context,
  baseURL,
}) => {
  await signUpByHand(page);
  await waitForWorker(page);
  await waitControlled(page);
  const firstVersion = await pageVersion(page);
  expect(firstVersion).toBeTruthy();
  expect(firstVersion).not.toBe("test-v2");

  await blockTaskPosts(context, baseURL, true);
  await page.getByLabel("Catch a thought").fill("Waiting across update");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open("taskapp");
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const database = request.result;
              const count = database.transaction("thoughts").objectStore("thoughts").count();
              count.onsuccess = () => {
                resolve(count.result);
                database.close();
              };
              count.onerror = () => reject(count.error);
            };
          }),
      ),
    )
    .toBe(1);

  await useSecondVersion(context, baseURL);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await waitForWaitingWorker(page);
  // Someone reading a clean tab is never reloaded under them; it switches when it next comes to
  // the front.
  await page.waitForTimeout(500);
  expect(await pageVersion(page)).toBe(firstVersion);
  await expect(page.getByText("A new version is ready", { exact: true })).toHaveCount(0);
  const autoSwitch = page.waitForEvent("framenavigated", { timeout: 15_000 });
  await comeToFront(page);
  await autoSwitch;
  await expect.poll(() => pageVersion(page), { timeout: 15_000 }).toBe("test-v2");
  await expect(page.getByText("A new version is ready", { exact: true })).toHaveCount(0);

  // The page's files and the server's answers are the same new version, never a mix.
  const loaded = await page.evaluate(async () => {
    const src = document.querySelector('script[type="module"]')?.getAttribute("src");
    const script = src ? await fetch(src).then((answer) => answer.text()) : "";
    const header = await fetch("/api/health").then((answer) =>
      answer.headers.get("taskapp-version"),
    );
    return {
      version: window.__APP_VERSION__,
      src,
      hasNewScript: script.includes("test-v2"),
      header,
    };
  });
  expect(loaded.version).toBe("test-v2");
  expect(loaded.header).toBe("test-v2");
  expect(loaded.hasNewScript).toBe(true);

  // The thought kept on the device before the switch is sent after it, once.
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await blockTaskPosts(context, baseURL, false);
  expect((await context.cookies()).filter((c) => c.name === "taskapp-test-block-tasks")).toEqual(
    [],
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Waiting across update", { exact: true })).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open("taskapp");
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const database = request.result;
              const count = database.transaction("thoughts").objectStore("thoughts").count();
              count.onsuccess = () => {
                resolve(count.result);
                database.close();
              };
              count.onerror = () => reject(count.error);
            };
          }),
      ),
    )
    .toBe(0);
});

test("AC-010.10 a tab with text in its box shows A new version is ready, and Reload switches it", async ({
  page,
  context,
  baseURL,
  use,
}) => {
  await signUpByHand(page);
  await waitForWorker(page);
  await waitControlled(page);
  const firstVersion = await pageVersion(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("A half-typed thought");
  await expect(box).toHaveValue("A half-typed thought");

  await useSecondVersion(context, baseURL);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("A new version is ready", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  expect(await pageVersion(page)).toBe(firstVersion);
  await expect(box).toHaveValue("A half-typed thought");

  const navigated = page.waitForEvent("framenavigated");
  await use(page.getByRole("button", { name: "Reload" }));
  await navigated;
  await expect.poll(() => pageVersion(page), { timeout: 15_000 }).toBe("test-v2");
  await expect(page.getByText("A new version is ready", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Catch a thought")).toHaveValue("");
});

test("AC-010.10 a second tab with text stops the clean tab switching and both show A new version is ready", async ({
  page,
  context,
  baseURL,
  use,
}) => {
  await signUpByHand(page);
  await waitForWorker(page);
  await waitControlled(page);
  const second = await context.newPage();
  await second.goto("/unsorted");
  await expect(second.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await waitControlled(second);
  const firstVersion = await pageVersion(page);
  const box = second.getByLabel("Catch a thought");
  await box.fill("Text in the second tab");

  await useSecondVersion(context, baseURL);
  await second.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(second.getByText("A new version is ready", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await page.bringToFront();
  await comeToFront(page);
  await expect(page.getByText("A new version is ready", { exact: true })).toBeVisible();
  expect(await pageVersion(page)).toBe(firstVersion);
  expect(await pageVersion(second)).toBe(firstVersion);
  await expect(box).toHaveValue("Text in the second tab");

  // Reload from the clean tab switches it; the tab with typed text stays on the old version.
  const navigated = page.waitForEvent("framenavigated");
  await use(page.getByRole("button", { name: "Reload" }));
  await navigated;
  await expect.poll(() => pageVersion(page), { timeout: 15_000 }).toBe("test-v2");
  expect(await pageVersion(second)).toBe(firstVersion);
  await expect(box).toHaveValue("Text in the second tab");
  await second.close();
});

test("AC-010.10 a task page with a typed change is not switched, and shows A new version is ready", async ({
  page,
  context,
  baseURL,
}) => {
  await signUpByHand(page);
  await waitForWorker(page);
  await waitControlled(page);
  const id = await catchByRequest(page, "Words before");
  await page.goto(`/tasks/${id}`);
  await waitControlled(page);
  const firstVersion = await pageVersion(page);
  const words = page.getByLabel("First step");
  await expect(words).toHaveValue("Words before");
  await words.fill("Words typed but not saved");

  await useSecondVersion(context, baseURL);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await waitForWaitingWorker(page);
  await comeToFront(page);
  await expect(page.getByText("A new version is ready", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  expect(await pageVersion(page)).toBe(firstVersion);
  await expect(words).toHaveValue("Words typed but not saved");
});
