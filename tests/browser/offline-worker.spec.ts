import { expect, test } from "./app-test.ts";
import { allowServiceWorkers, cutConnection, waitForWorker } from "./offline.ts";
import { accountIdOn, catchByRequest, fileByRequest, placesOn, signUpByHand } from "./setup.ts";

allowServiceWorkers();

async function waitForCopies(page: import("@playwright/test").Page, count: number): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<number>((resolve, reject) => {
              const request = indexedDB.open("taskapp");
              request.onerror = () => reject(request.error);
              request.onsuccess = () => {
                const database = request.result;
                const counted = database.transaction("copies").objectStore("copies").count();
                counted.onsuccess = () => {
                  resolve(counted.result);
                  database.close();
                };
                counted.onerror = () => reject(counted.error);
              };
            }),
        ),
      { timeout: 5000 },
    )
    .toBeGreaterThanOrEqual(count);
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
  await page.goto("/unsorted");
  await expect(page.getByText("Worker deep link", { exact: true })).toBeVisible();
  await page.goto(`/tasks/${thoughtId}`);
  await expect(page.getByLabel("First step")).toHaveValue("Worker deep link");
  await waitForCopies(page, 5);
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
