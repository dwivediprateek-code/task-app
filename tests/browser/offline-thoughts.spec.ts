import { expect, test } from "./app-test.ts";
import { catchByRequest, openSettings, signUpByHand } from "./setup.ts";

const refuseAnswer = {
  status: 400,
  contentType: "application/json",
  headers: { "taskapp-version": "test" },
  body: JSON.stringify({ code: "refused" }),
};

test("AC-010.1, AC-010.2, AC-010.3 waiting thoughts show on Ready, Unsorted and a task page, survive a reload and then send once", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const existingId = await catchByRequest(page, "Existing task");
  await page.getByRole("link", { name: "Ready" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();

  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  const box = page.getByLabel("Catch a thought");

  await box.fill("Caught on Ready");
  await box.press("Enter");
  await expect(page.getByText("1 thought waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (2)" })).toBeVisible();

  await page.getByRole("link", { name: "Unsorted (2)" }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await box.fill("Caught on Unsorted");
  await box.press("Enter");
  await expect(page.getByText("2 thoughts waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(2);
  const caught = await page
    .locator(".unsorted .thought")
    .filter({ hasText: "Caught on" })
    .locator(".thought-words")
    .allTextContents();
  expect(caught).toEqual(["Caught on Unsorted", "Caught on Ready"]);

  await page.goto(`/tasks/${existingId}`);
  await expect(page.getByText("2 thoughts waiting to send", { exact: true })).toBeVisible();
  await box.fill("Caught on a task");
  await box.press("Enter");
  await expect(page.getByText("3 thoughts waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (4)" })).toBeVisible();
  await expectAccessible();

  // A reload keeps them on the device while the connection is still missing for saving.
  await page.reload();
  await expect(page.getByText("3 thoughts waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (4)" })).toBeVisible();

  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("3 thoughts waiting to send", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Unsorted (4)" }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  for (const words of ["Caught on Ready", "Caught on Unsorted", "Caught on a task"]) {
    await expect(page.getByText(words, { exact: true })).toHaveCount(1);
  }
});

test("AC-010.3 a refused thought says Not saved, later thoughts still send, and Try again sends it", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  let refuse = true;
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (!refuse) return route.continue();
    return route.fulfill(refuseAnswer);
  });
  const box = page.getByLabel("Catch a thought");
  await box.fill("Refused one");
  await box.press("Enter");
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expectAccessible();

  refuse = false;
  await box.fill("Later one");
  await box.press("Enter");
  await expect(page.getByText("Later one", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (2)" })).toBeVisible();
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();

  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (2)" })).toBeVisible();
  await expect(page.getByText("Refused one", { exact: true })).toHaveCount(1);
});

test("AC-010.3, AC-010.8 Remove asks first and works offline, and the storage warning shows once until thoughts are sent", async ({
  page,
  context,
  use,
  expectAccessible,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      configurable: true,
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
  });
  await signUpByHand(page);
  let refuse = true;
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (refuse) return route.fulfill(refuseAnswer);
    return route.abort();
  });
  const box = page.getByLabel("Catch a thought");
  await box.fill("Refused one");
  await box.press("Enter");
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();

  refuse = false;
  await box.fill("Memory one");
  await box.press("Enter");
  await expect(
    page.getByText(
      "This browser can't keep unsent thoughts. Keep the app open until they're sent.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByText("1 thought waiting to send", { exact: true })).toBeVisible();

  await context.setOffline(true);
  await use(page.getByRole("button", { name: "Remove" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Remove this thought?", { exact: true })).toBeVisible();
  await expect(
    page.getByText("It hasn't been saved anywhere else.", { exact: true }),
  ).toBeVisible();
  await expectAccessible();
  await use(page.getByRole("dialog").getByRole("button", { name: "Keep it" }));
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await use(page.getByRole("button", { name: "Remove" }));
  await use(page.getByRole("dialog").getByRole("button", { name: "Remove" }));
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await context.setOffline(false);

  // The warning stays until the thought held in memory is sent.
  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(
    page.getByText(
      "This browser can't keep unsent thoughts. Keep the app open until they're sent.",
      { exact: true },
    ),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("Memory one", { exact: true })).toHaveCount(1);
});

test("AC-010.3 Settings says how many thoughts are waiting and how many are not saved", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  let mode: "refuse" | "offline" = "refuse";
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (mode === "refuse") return route.fulfill(refuseAnswer);
    return route.abort();
  });
  const box = page.getByLabel("Catch a thought");
  await box.fill("Refused one");
  await box.press("Enter");
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();

  mode = "offline";
  await box.fill("Waiting one");
  await box.press("Enter");
  await box.fill("Waiting two");
  await box.press("Enter");
  await expect(page.getByText("2 thoughts waiting to send", { exact: true })).toBeVisible();

  await openSettings(page);
  const settings = page.locator(".settings");
  await expect(settings.getByText("2 thoughts waiting to send", { exact: true })).toBeVisible();
  await expect(settings.getByText("1 thought not saved", { exact: true })).toBeVisible();
  await expectAccessible();
});

test("AC-010.3 Start sorting counts only thoughts the server has, on Ready and Unsorted", async ({
  page,
}) => {
  await signUpByHand(page);
  await page.getByRole("link", { name: "Ready" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  const box = page.getByLabel("Catch a thought");
  await box.fill("Only on this device");
  await box.press("Enter");
  await expect(page.getByText("1 thought waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByText("Nothing is ready", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start sorting" })).toHaveCount(0);
  await page.getByRole("link", { name: "Unsorted (1)" }).click();
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start sorting" })).toHaveCount(0);

  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Start sorting" })).toBeVisible();
});
