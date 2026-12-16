import { expect, test } from "./app-test.ts";
import { allowServiceWorkers, cutConnection, waitForWorker } from "./offline.ts";
import { accountIdOn, catchByRequest, fileByRequest, placesOn, signUpByHand } from "./setup.ts";

allowServiceWorkers();

async function copyData(page: import("@playwright/test").Page, key: unknown[]): Promise<unknown> {
  return page.evaluate(
    (serialized) =>
      new Promise<unknown>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const all = database.transaction("copies").objectStore("copies").getAll();
          all.onsuccess = () => {
            const found = (all.result as Array<{ key: string; data: unknown }>).find(
              (copy) => copy.key === serialized,
            );
            database.close();
            resolve(found?.data);
          };
          all.onerror = () => reject(all.error);
        };
      }),
    JSON.stringify(key),
  );
}

async function waitForCopy(
  page: import("@playwright/test").Page,
  key: unknown[],
  has: (data: unknown) => boolean,
): Promise<void> {
  await expect.poll(async () => has(await copyData(page, key)), { timeout: 5000 }).toBe(true);
}

test("AC-010.6 and AC-010.9 the worker caches the app files, never answers /api, and opens /ready and a deep link offline from scratch", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  await fileByRequest(page, { original: "Worker ready task", placeId: place.id });
  const thoughtId = await catchByRequest(page, "Worker deep link");
  await page.goto("/ready");
  await expect(page.getByText("Worker ready task", { exact: true })).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "ready", accountId],
    (data) =>
      Array.isArray(data) &&
      (data as Array<{ words: string }>).some((task) => task.words === "Worker ready task"),
  );
  await page.goto("/unsorted");
  await expect(page.getByText("Worker deep link", { exact: true })).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "unsorted", accountId],
    (data) =>
      Array.isArray(data) &&
      (data as Array<{ words: string }>).some((task) => task.words === "Worker deep link"),
  );
  await page.goto(`/tasks/${thoughtId}`);
  await expect(page.getByLabel("First step")).toHaveValue("Worker deep link");
  await waitForCopy(
    page,
    ["task", accountId, thoughtId],
    (data) =>
      typeof data === "object" &&
      data !== null &&
      (data as { words?: string }).words === "Worker deep link",
  );
  await waitForWorker(page);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const keys = await caches.keys();
        return keys.some((key) => key.startsWith("taskapp-app-"));
      }),
    )
    .toBe(true);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  expect(accountId).toBeTruthy();

  await cutConnection(context);
  // /api is never answered by the worker, even offline.
  const api = await page.evaluate(() =>
    fetch("/api/health").then(
      () => "answered",
      () => "failed",
    ),
  );
  expect(api).toBe("failed");

  const readyPage = await context.newPage();
  await readyPage.goto("/ready");
  await expect(readyPage.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(readyPage.getByText("Worker ready task", { exact: true })).toBeVisible();
  await expect(readyPage.locator("#offline-line")).toContainText("Offline.");

  const deepPage = await context.newPage();
  await deepPage.goto(`/tasks/${thoughtId}`);
  await expect(deepPage.getByLabel("First step")).toHaveValue("Worker deep link");
  await expect(deepPage.getByRole("heading", { name: "Worker deep link" })).toBeVisible();
});

test("AC-010.6 files sent with Vary: Origin still open offline from the worker", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: "taskapp-test-vary", value: "1", url: baseURL ?? "https://127.0.0.1:4330" },
  ]);
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await waitForCopy(page, ["tasks", "ready", accountId], (data) => Array.isArray(data));
  await waitForWorker(page);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const sent = await page.evaluate(() =>
    fetch(document.querySelector('script[type="module"]')?.getAttribute("src") ?? "/").then(
      (answer) => answer.headers.get("vary"),
    ),
  );
  expect(sent).toBe("Origin");

  await cutConnection(context);
  const reopened = await context.newPage();
  await reopened.goto("/ready");
  await expect(reopened.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(reopened.locator("#offline-line")).toContainText("Offline.");
});
