import { expect, test } from "./app-test.ts";
import { blockTaskPosts } from "./offline.ts";
import { aFreshEmail, signUpByHand } from "./setup.ts";

test("AC-010.1 the device database is opened when the app starts", async ({ page }) => {
  await signUpByHand(page);
  const shape = await page.evaluate(async () => {
    const databases = await indexedDB.databases();
    const found = databases.find((entry) => entry.name === "taskapp");
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("taskapp");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const stores = [...database.objectStoreNames];
    const version = database.version;
    database.close();
    return { found: !!found, version, stores: stores.sort() };
  });
  expect(shape).toEqual({ found: true, version: 1, stores: ["copies", "meta", "thoughts"] });
});

test("AC-010.6, AC-010.8 with IndexedDB blocked the app still runs and catches a thought", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      configurable: true,
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
  });
  const email = aFreshEmail();
  await signUpByHand(page, email);
  await page.getByLabel("Catch a thought").fill("Caught without a database");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Caught without a database")).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
});

test("AC-010.1 a waiting thought written to the device survives a reload and saves once", async ({
  page,
}) => {
  await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  const box = page.getByLabel("Catch a thought");
  await box.fill("Kept on device");
  await box.press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByText("Kept on device")).toBeVisible();
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();

  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("Kept on device")).toHaveCount(1);
});

test("AC-010.1 a thought is on the device even when the tab is closed straight after catching it", async ({
  page,
  context,
  baseURL,
}) => {
  await signUpByHand(page);
  // The server refuses the send for now, so the thought can only be on the device.
  await blockTaskPosts(context, baseURL, true);
  const tab = await context.newPage();
  await tab.goto("/unsorted");
  const box = tab.getByLabel("Catch a thought");
  await box.fill("Caught just before closing");
  await box.press("Enter");
  // No wait: the tab goes at once, as when the app is closed straight after.
  await tab.close();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByText("Caught just before closing")).toBeVisible();
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
});
