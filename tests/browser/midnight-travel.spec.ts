import { expect, test } from "./app-test.ts";
import {
  changeTimeZone,
  fileByRequest,
  placesOn,
  setDates,
  signUpByHand,
  todayOn,
} from "./setup.ts";

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test("AC-005.11 a list left open moves to the new day, and keeps a half-typed thought", async ({
  page,
}) => {
  await signUpByHand(page);
  // Start from UTC: the device's own zone can be a day ahead of UTC (India after midnight),
  // and showing the task in UTC relies on UTC being no earlier than the starting day.
  await changeTimeZone(page, "UTC");
  const base = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");

  // Find a zone whose day differs from this one, so the day really changes while the list is open.
  await changeTimeZone(page, "Pacific/Kiritimati");
  const ahead = await todayOn(page);
  let hiddenZone = "UTC";
  let shownZone = "Pacific/Kiritimati";
  let waitsFor = ahead;
  if (ahead === base) {
    await changeTimeZone(page, "Pacific/Pago_Pago");
    hiddenZone = "Pacific/Pago_Pago";
    shownZone = "UTC";
    waitsFor = base;
  }
  await changeTimeZone(page, hiddenZone);

  const task = await fileByRequest(page, { words: "On its day", placeId: place.id });
  await setDates(page, task.id, { bringBackOn: waitsFor });

  await page.clock.install();
  await page.goto("/ready");
  await expect(page.getByText("On its day")).toHaveCount(0);

  // Words half typed into the catch box stay while the day changes underneath.
  const box = page.getByLabel("Catch a thought");
  await box.fill("Half typed words");

  await changeTimeZone(page, shownZone);
  // One refresh round is enough: let its answer arrive before advancing the clock again, so a
  // fast-forwarded request timeout can't cancel the check under a busy test runner.
  const refreshed = page.waitForResponse(
    (response) => response.url().includes("/api/tasks?state=ready") && response.status() === 200,
  );
  await page.clock.runFor(65_000);
  await refreshed;

  await expect(page.getByText("On its day")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("Catch a thought")).toHaveValue("Half typed words");
});

test("AC-005.11 dates are the account's day, whatever the device says", async ({ page }) => {
  await signUpByHand(page);
  await changeTimeZone(page, "Pacific/Kiritimati");
  const today = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");

  const todayTask = await fileByRequest(page, {
    words: "Due on the account's day",
    placeId: place.id,
  });
  const tomorrowTask = await fileByRequest(page, { words: "Due the day after", placeId: place.id });
  await setDates(page, todayTask.id, { dueOn: today });
  await setDates(page, tomorrowTask.id, { dueOn: addDays(today, 1) });

  await page.goto("/ready");
  await expect(page.getByText("due today", { exact: true })).toBeVisible();
  await expect(page.getByText("due tomorrow", { exact: true })).toBeVisible();
});
