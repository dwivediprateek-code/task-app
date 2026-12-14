import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  createProjectByRequest,
  fileByRequest,
  moveByRequest,
  placesOn,
  setDates,
  signUpByHand,
  todayOn,
  waitForHeading,
} from "./setup.ts";

function daysAway(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test("AC-006.4 step 2 shows each group, says what each is, and keeps Done closed", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");

  await createProjectByRequest(page, "A stuck project");
  const overdue = await fileByRequest(page, { original: "Overdue task", placeId: place.id });
  await setDates(page, overdue.id, { dueOn: daysAway(today, -2) });
  const handed = await catchByRequest(page, "Handed task");
  await moveByRequest(page, handed, "with_others", { withWhom: "Sam" });
  await setDates(page, handed, { dueOn: daysAway(today, -1) });
  const later = await catchByRequest(page, "Later task");
  await moveByRequest(page, later, "later");
  await setDates(page, later, { bringBackOn: daysAway(today, 1) });
  const done = await catchByRequest(page, "Done task");
  await moveByRequest(page, done, "done", { placeId: place.id });
  const both = await fileByRequest(page, { original: "Both dates", placeId: place.id });
  await setDates(page, both.id, { dueOn: today, bringBackOn: daysAway(today, 1) });

  // One dated task makes the reset open at step 2.
  const dated = await fileByRequest(page, { original: "A dated task", placeId: place.id });
  await setDates(page, dated.id, { dueOn: today });
  await page.goto("/reset");
  await use(page.getByRole("button", { name: "Start" }));
  await waitForHeading(page, "Look at last week and next week");
  await expectAccessible();

  // Text locators: Playwright's Firefox crashes resolving ARIA roles on this step.
  await expect(page.getByText("Overdue task")).toBeVisible();
  await expect(page.getByText("Handed task")).toBeVisible();
  await expect(page.getByText("With Sam")).toBeVisible();

  await expect(page.getByText("Later task")).toBeVisible();
  await expect(page.getByText("Later", { exact: true })).toBeVisible();
  await expect(page.getByText("Both dates")).toHaveCount(1);
  await expect(page.getByText(/Due .* · Back /)).toBeVisible();

  const doneButton = page.locator("button").filter({ hasText: "Done last week (1)" });
  await expect(doneButton).toBeVisible();
  await expect(page.getByText("Done task")).not.toBeVisible();
  await doneButton.click();
  await expect(page.getByText("Done task")).toBeVisible();

  await use(page.locator("a").filter({ hasText: "Overdue task" }).first());
  await expect(page.locator("h1")).toHaveText("Overdue task");
  await use(page.locator("button").filter({ hasText: "Close" }).first());
  await waitForHeading(page, "Look at last week and next week");

  await use(page.locator("button").filter({ hasText: "Looks right" }));
  await waitForHeading(page, "Give every project a next step");
});
