import { expect, test } from "./app-test.ts";
import {
  aResetAt,
  catchByRequest,
  createProjectByRequest,
  moveByRequest,
  setResetState,
  signUpByHand,
  startResetByRequest,
  todayOn,
  waitForHeading,
} from "./setup.ts";

function daysAway(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test("AC-006.1 Start opens step 1, and Stop then Carry on keeps the place", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "A loose end");
  await use(page.getByRole("link", { name: "More" }));
  await use(page.getByRole("link", { name: "Weekly reset" }));
  await expect(page.getByRole("heading", { name: "Weekly reset" })).toBeVisible();
  await expectAccessible();

  await use(page.getByRole("button", { name: "Start" }));
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByRole("heading", { name: "Sort every loose end" })).toBeVisible();

  await use(page.getByRole("button", { name: "Stop" }));
  await expect(page.getByText("Step 1 of 5. Your place is saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  await use(page.getByRole("button", { name: "Carry on" }));
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByRole("heading", { name: "Sort every loose end" })).toBeVisible();
});

test("AC-006.1 a second browser carries on at the same step", async ({ page }) => {
  await signUpByHand(page);
  await catchByRequest(page, "A loose end");
  await aResetAt(page, 1);

  const other = await page.context().newPage();
  await other.goto("/reset");
  await expect(other.getByText("Step 1 of 5. Your place is saved.")).toBeVisible();
  await other.getByRole("button", { name: "Carry on" }).click();
  await waitForHeading(other, "Sort every loose end");
  await expect(other.getByRole("heading", { name: "Sort every loose end" })).toBeVisible();
  await other.close();
});

test("AC-006.1 Back returns to the list on a phone", async ({ page, use }, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  await catchByRequest(page, "A loose end");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await use(page.getByRole("link", { name: "Back" }));
  await expect(page.getByText("Step 1 of 5. Your place is saved.")).toBeVisible();
});

test("AC-006.1 a reset that ran out shows Start, not Carry on", async ({ page }) => {
  await signUpByHand(page);
  await catchByRequest(page, "A loose end");
  await aResetAt(page, 1);
  const today = await todayOn(page);
  await setResetState(page, { resetStartedAt: `${daysAway(today, -8)}T09:00:00Z` });

  await page.goto("/reset");
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Carry on" })).toHaveCount(0);

  // Opening the step address with a reset that ran out says so and offers Start.
  await page.goto("/reset/step");
  await waitForHeading(page, "This reset ran out");
  await expect(
    page.getByText("This reset ran out, because it started more than 7 days ago."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
});

test("AC-001.9 W opens the weekly reset", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await page.keyboard.press("w");
  await expect(page.getByRole("heading", { name: "Weekly reset" })).toBeVisible();
});

test("R-010 a phone has no catch box in a reset, and the step has no menu", async ({
  page,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  await page.goto("/reset");
  await expect(page.getByLabel("Catch a thought")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();

  await catchByRequest(page, "A loose end");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await expect(page.getByLabel("Catch a thought")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
});

test("R-010 a desktop keeps the catch box beside the steps", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await catchByRequest(page, "A loose end");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await expect(page.getByLabel("Catch a thought")).toBeVisible();
  await expect(page.getByText("Step 1 of 5. Your place is saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  // The step is already beside the list, so there is nothing to carry on to.
  await expect(page.getByRole("button", { name: "Carry on" })).toHaveCount(0);
});

test("AC-006.2 each step is marked in words, and skipping says what it costs", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "A stuck project");
  await aResetAt(page, 2);

  await page.goto("/reset");
  const rows = page.locator(".reset-step-row");
  await expect(rows.nth(0)).toContainText("Nothing to do");
  await expect(rows.nth(1)).toContainText("Now");
  await expect(rows.nth(2)).toContainText("Give every project a next step");

  await use(page.getByRole("button", { name: "Carry on" }));
  await expect(page.getByText("It won't count unless you come back to it.")).toBeVisible();
  // The step's heading takes focus when it opens; pressing Skip before then loses the key.
  await expect(
    page.getByRole("heading", { level: 2, name: "Look at last week and next week" }),
  ).toBeFocused();
  await use(page.getByRole("button", { name: "Skip this step" }));
  await waitForHeading(page, "Give every project a next step");
  await expect(page.getByRole("heading", { name: "Give every project a next step" })).toBeVisible();
});

test("AC-006.13 when 7 days run out while a step is open, the next answer still happens and Start is offered", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const later = await catchByRequest(page, "A later task");
  await moveByRequest(page, later, "later");
  const viewAtStart = await startResetByRequest(page);
  expect(viewAtStart.reset?.at).toBe(5);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");

  const today = await todayOn(page);
  await setResetState(page, { resetStartedAt: `${daysAway(today, -8)}T09:00:00Z` });
  await use(page.locator("button").filter({ hasText: /^Delete$/ }));

  await waitForHeading(page, "This reset ran out");
  await expect(
    page.getByText("This reset ran out, because it started more than 7 days ago."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  // Delete still did what it says to the task.
  const trashed = await page.evaluate(async () => {
    const session = await fetch("/api/session").then((answer) => answer.json());
    const answer = await fetch("/api/tasks?state=trashed", {
      headers: { "taskapp-account": session.account.id },
    });
    return answer.json();
  });
  expect(trashed.map((task: { id: string }) => task.id)).toContain(later);
});
