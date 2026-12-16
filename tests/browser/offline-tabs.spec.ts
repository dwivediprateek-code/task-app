import { expect, test } from "./app-test.ts";
import { accountIdOn, signUpByHand } from "./setup.ts";

async function unsortedWords(page: import("@playwright/test").Page): Promise<string[]> {
  const accountId = await accountIdOn(page);
  return page.evaluate(async (accountId) => {
    const answer = await fetch("/api/tasks?state=unsorted", {
      headers: { "taskapp-account": accountId },
    });
    if (!answer.ok) throw new Error(`reading Unsorted answered ${answer.status}`);
    const list = (await answer.json()) as Array<{ words: string }>;
    return list.map((task) => task.words);
  }, accountId);
}

test("AC-010.2 two tabs sharing the device send each waiting thought once in order, and marks drop in both", async ({
  context,
  page,
}) => {
  await signUpByHand(page);
  const second = await context.newPage();
  await second.goto("/unsorted");
  await expect(second.getByRole("heading", { name: "Unsorted" })).toBeVisible();

  await context.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  const boxA = page.getByLabel("Catch a thought");
  const boxB = second.getByLabel("Catch a thought");
  await boxA.fill("Tab A thought");
  await boxA.press("Enter");
  await expect(page.getByText("1 thought waiting to send", { exact: true })).toBeVisible();
  await page.waitForTimeout(15);
  await boxB.fill("Tab B thought");
  await boxB.press("Enter");

  await expect(page.getByText("2 thoughts waiting to send", { exact: true })).toBeVisible();
  await expect(second.getByText("2 thoughts waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(2);
  await expect(second.getByText("Waiting to send", { exact: true })).toHaveCount(2);

  await context.unroute("**/api/tasks");
  const reconnectedAt = Date.now();
  await Promise.all([
    page.evaluate(() => window.dispatchEvent(new Event("online"))),
    second.evaluate(() => window.dispatchEvent(new Event("online"))),
  ]);
  await expect
    .poll(() => unsortedWords(page), { timeout: 5000, intervals: [50] })
    .toEqual(["Tab B thought", "Tab A thought"]);
  expect(Date.now() - reconnectedAt).toBeLessThan(5000);

  // Each mark drops in both tabs, and each thought is listed once.
  await expect(page.getByText("2 thoughts waiting to send", { exact: true })).toHaveCount(0);
  await expect(second.getByText("2 thoughts waiting to send", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  await expect(second.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (2)" })).toBeVisible();
  await expect(second.getByRole("link", { name: "Unsorted (2)" })).toBeVisible();
  await expect(page.getByText("Tab A thought", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Tab B thought", { exact: true })).toHaveCount(1);
  expect(await unsortedWords(page)).toEqual(["Tab B thought", "Tab A thought"]);
  await second.close();
});

test("AC-010.2 a send whose answer is lost halfway is sent again and kept once", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  let first = true;
  let startedResolve!: () => void;
  const started = new Promise<void>((resolve) => {
    startedResolve = resolve;
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() !== "POST" || !first) return route.continue();
    first = false;
    startedResolve();
    await route.fetch();
    await gate;
    // Going offline can already abort the browser's waiting route; the client still sees failure.
    await route
      .fulfill({
        status: 503,
        contentType: "application/json",
        headers: { "taskapp-version": "test" },
        body: JSON.stringify({ code: "server_error" }),
      })
      .catch(() => undefined);
  });

  const box = page.getByLabel("Catch a thought");
  await box.fill("Lost answer");
  await box.press("Enter");
  await started;

  // The connection drops while the request is under way, after the server saved it.
  await context.setOffline(true);
  release();
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();

  // Back online: the same ID is sent again, and the server keeps one task.
  await page.unroute("**/api/tasks");
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("Lost answer", { exact: true })).toHaveCount(1);
  expect(await unsortedWords(page)).toEqual(["Lost answer"]);
});
