import { expect, test } from "./app-test.ts";
import {
  aResetAt,
  catchByRequest,
  fileByRequest,
  placesOn,
  setDates,
  signUpByHand,
  startResetByRequest,
  todayOn,
  waitForHeading,
} from "./setup.ts";

/** A dated Ready task, so step 2 has something and step 1 stays for the test. */
async function aDatedTask(page: Parameters<typeof todayOn>[0]): Promise<void> {
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { original: "A dated task", placeId: place.id });
  await setDates(page, task.id, { dueOn: await todayOn(page) });
}

test("AC-006.3 sorting inside the reset clears the step by itself, with a line about the last card", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await aDatedTask(page);
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByLabel("First step")).toBeVisible();

  await use(page.getByRole("radio", { name: "Computer" }));
  await use(page.getByRole("button", { name: "File it" }));

  await waitForHeading(page, "Look at last week and next week");
  await expect(
    page.getByRole("heading", { level: 2, name: "Look at last week and next week" }),
  ).toBeVisible();
  const line = page.getByRole("status").filter({ hasText: "was filed" });
  await expect(line).toBeVisible();
  await expectAccessible();

  await use(line.getByRole("link", { name: "Open" }));
  await expect(page.getByRole("heading", { name: "A loose end" })).toBeVisible();
  await use(page.getByRole("button", { name: "Close" }));
  await expect(
    page.getByRole("heading", { level: 2, name: "Look at last week and next week" }),
  ).toBeVisible();
});

test("AC-006.3 skipped loose ends offer Sort the rest and Skip this step, and no way out to Ready", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await aDatedTask(page);
  await catchByRequest(page, "Another loose end");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByLabel("First step")).toBeVisible();

  await use(page.getByRole("button", { name: "Skip", exact: true }));
  await use(page.getByRole("button", { name: "Skip", exact: true }));
  await expect(page.getByRole("button", { name: "Sort the rest" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip this step" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Ready" })).toHaveCount(0);

  await use(page.getByRole("button", { name: "Sort the rest" }));
  await expect(page.getByLabel("First step")).toBeVisible();
});

test("AC-006.3 Stop with a changed card asks first", async ({ page, use }) => {
  await signUpByHand(page);
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByLabel("First step")).toBeVisible();

  await page.getByLabel("First step").fill("Changed on purpose");
  await use(page.getByRole("button", { name: "Stop" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await use(page.getByRole("button", { name: "Keep editing" }));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sort every loose end" })).toBeVisible();

  await use(page.getByRole("button", { name: "Stop" }));
  await use(page.getByRole("button", { name: "Discard" }));
  await expect(page.getByText("Step 1 of 5. Your place is saved.")).toBeVisible();
});

test("AC-006.3 leaving with a changed card asks first, as in sorting", async ({
  page,
  use,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByLabel("First step")).toBeVisible();

  await page.getByLabel("First step").fill("Changed on purpose");
  await use(page.getByRole("link", { name: "Back" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await use(page.getByRole("button", { name: "Discard" }));
  await expect(page.getByText("Step 1 of 5. Your place is saved.")).toBeVisible();
});

test("AC-006.3 a thought still waiting to save stops the step clearing, and says so", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("A loose end");
  // The thought shows before it's sent, and the reset needs the server to have it.
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/tasks" &&
      response.ok(),
  );
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("A loose end")).toBeVisible();
  await saved;
  await startResetByRequest(page);

  // The thought's save is cut off, so it stays on this device.
  await page.route("**/api/tasks", (route) => {
    const request = route.request();
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/tasks") {
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        headers: { "taskapp-version": "test" },
        body: JSON.stringify({ code: "bad_request" }),
      });
    }
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Waiting to save");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to save")).toBeVisible();

  await use(page.getByRole("link", { name: "More" }));
  await use(page.getByRole("link", { name: "Weekly reset" }));
  await use(page.getByRole("button", { name: "Carry on" }));
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByLabel("First step")).toBeVisible();
  await use(page.getByRole("radio", { name: "Computer" }));
  await use(page.getByRole("button", { name: "File it" }));

  await expect(page.getByText("1 thought is still waiting to save.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sort every loose end" })).toBeVisible();
});

test("AC-006.3 File it is in reach on a phone", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");

  const button = page.getByRole("button", { name: "File it" });
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  if (!box || !viewport) return;
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
});
