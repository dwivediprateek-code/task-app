import { resetDay, weekdayDay, weekStart } from "../../src/shared/reset-weeks.ts";
import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  createProjectByRequest,
  fileByRequest,
  placesOn,
  resetViewOn,
  setDates,
  signUpByHand,
  startResetByRequest,
  todayOn,
  waitForHeading,
} from "./setup.ts";

test("AC-006.8 finishing names the week it counts for, and a second finish in the week says it counted", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const week = weekStart(today, resetDay);

  await page.goto("/reset");
  await use(page.getByRole("button", { name: "Start" }));
  await waitForHeading(page, "You're reset");
  await expect(page.locator("h2").filter({ hasText: "You're reset" })).toBeFocused();
  await expect(page.getByText(`week of ${weekdayDay(week, today)}`)).toBeVisible();
  await expect(
    page
      .locator(".reset-finish")
      .getByText(`The next one is ${weekdayDay(viewNext(today), today)}`),
  ).toBeVisible();

  await use(page.getByRole("link", { name: "See what's ready" }));
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.goto("/reset");
  await expect(page.getByText("This week's reset is done.")).toBeVisible();
  await use(page.getByRole("button", { name: "Start another" }));
  await waitForHeading(page, "You're reset");
  await expect(page.getByText("was already counted")).toBeVisible();
});

function viewNext(today: string): string {
  const date = new Date(`${weekStart(today, resetDay)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 7);
  return date.toISOString().slice(0, 10);
}

test("AC-006.8 skipped steps can be done now and then count", async ({ page, use }) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { original: "A dated task", placeId: place.id });
  await setDates(page, task.id, { dueOn: await todayOn(page) });

  const view = await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look at last week and next week");
  await use(page.locator("button").filter({ hasText: "Skip this step" }));
  await waitForHeading(page, "The steps you skipped");

  await use(page.locator("button").filter({ hasText: "Do them now" }));
  await waitForHeading(page, "Look at last week and next week");
  await use(page.locator("button").filter({ hasText: "Looks right" }));
  await waitForHeading(page, "You're reset");
  expect((await resetViewOn(page)).week.counted).toBe(true);
  expect(view.reset?.id).toBeTruthy();
});

test("AC-006.8 ending without counting says so and names no week", async ({ page, use }) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { original: "A dated task", placeId: place.id });
  await setDates(page, task.id, { dueOn: await todayOn(page) });

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look at last week and next week");
  await use(page.locator("button").filter({ hasText: "Skip this step" }));
  await waitForHeading(page, "The steps you skipped");
  await use(page.locator("button").filter({ hasText: "End without counting" }));

  await waitForHeading(page, "Reset ended");
  await expect(
    page.getByText("It doesn't count, because you skipped Look at last week and next week."),
  ).toBeVisible();
  expect((await resetViewOn(page)).week.counted).toBe(false);
});

test("AC-006.8 finishing says what is still loose or stuck, with links", async ({ page, use }) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { original: "A dated task", placeId: place.id });
  await setDates(page, task.id, { dueOn: await todayOn(page) });

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look at last week and next week");

  // Something new arrives while the reset is open.
  await catchByRequest(page, "A new loose end");
  await createProjectByRequest(page, "A stuck project");

  await use(page.locator("button").filter({ hasText: "Skip this step" }));
  await waitForHeading(page, "Give every project a next step");
  await use(page.locator("button").filter({ hasText: "Skip this step" }));
  await waitForHeading(page, "The steps you skipped");
  await use(page.locator("button").filter({ hasText: "End without counting" }));

  await waitForHeading(page, "Reset ended");
  await expect(page.getByRole("link", { name: "1 new loose end" })).toBeVisible();
  await expect(page.getByRole("link", { name: "1 project is stuck" })).toBeVisible();
});

test("AC-006.8 a second browser that had the reset open shows the finish too", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { original: "A dated task", placeId: place.id });
  await setDates(page, task.id, { dueOn: await todayOn(page) });

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look at last week and next week");

  const other = await page.context().newPage();
  await other.goto("/reset/step");
  await other.locator("h1, h2").filter({ hasText: "Look at last week and next week" }).waitFor();

  await use(page.locator("button").filter({ hasText: "Looks right" }));
  await waitForHeading(page, "You're reset");

  // Returning to the second browser makes it read the reset again and show the ending.
  await other.bringToFront();
  await other.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(other.locator("h1, h2").filter({ hasText: "You're reset" })).toBeVisible({
    timeout: 10_000,
  });
  await other.close();
});
