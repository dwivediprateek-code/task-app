import { addDays } from "../../src/shared/day.ts";
import {
  nextWeekStartsOn,
  planResetDayChange,
  resetDayChangeWords,
  resetDaySetting,
  weekdayDay,
  weekStartsOn,
} from "../../src/shared/reset-weeks.ts";
import { expect, test } from "./app-test.ts";
import { openSettings, setResetState, signUpByHand, todayOn } from "./setup.ts";

test("AC-009.10 and AC-009.12 reset day waiting words, replace, cancel, and failed save retry", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  await openSettings(page);

  const select = page.getByLabel("Reset day");
  await expect(select).toHaveValue("7"); // Sunday
  await expect(page.locator(".settings-reset-waiting")).toHaveCount(0);

  // Choose Monday (1) -> waiting words appear.
  const toMonday = planResetDayChange(today, [], 1);
  const mondayChange = resetDaySetting(today, toMonday).change;
  if (!mondayChange) throw new Error("expected Monday change");
  await select.selectOption("1");
  await expect(page.locator(".settings-reset-waiting")).toHaveText(
    resetDayChangeWords(mondayChange, today),
  );
  await expectAccessible();

  // Replace with Thursday (4) -> waiting words update.
  const toThursday = planResetDayChange(today, toMonday, 4);
  const thursdayChange = resetDaySetting(today, toThursday).change;
  if (!thursdayChange) throw new Error("expected Thursday change");
  await select.selectOption("4");
  await expect(page.locator(".settings-reset-waiting")).toHaveText(
    resetDayChangeWords(thursdayChange, today),
  );

  // Choose Sunday (7) again -> cancels the waiting change.
  await select.selectOption("7");
  await expect(page.locator(".settings-reset-waiting")).toHaveCount(0);

  // Failed save keeps the chosen day, says Not saved, and Try again saves it.
  await page.route("**/api/settings/reset-day", (route) => {
    if (route.request().method() === "PUT") return route.abort();
    return route.continue();
  });
  await select.selectOption("3"); // Wednesday
  await expect(page.getByText("Not saved. Try again.")).toBeVisible();
  await expect(select).toHaveValue("3");

  await page.unroute("**/api/settings/reset-day");
  const toWednesday = planResetDayChange(today, [], 3);
  const wedChange = resetDaySetting(today, toWednesday).change;
  if (!wedChange) throw new Error("expected Wednesday change");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.locator(".settings-reset-waiting")).toHaveText(
    resetDayChangeWords(wedChange, today),
  );
});

test("AC-009.11 Ready reminder line and finish screen follow a reset day change", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  // Signed up 8 days ago so the reset line is due now.
  await setResetState(page, { signUpOn: addDays(today, -8) });

  // Change reset day to Monday (1).
  await openSettings(page);
  await page.getByLabel("Reset day").selectOption("1");
  const schedule = planResetDayChange(today, [], 1);
  const stretchedStart = weekStartsOn(today, schedule);
  const nextStart = nextWeekStartsOn(today, schedule);
  // Saved before moving on, and moved on through the app's own links as a person would, so no
  // request is cut off by a page load.
  await expect(page.getByText(/^This week runs until/)).toBeVisible();

  // Ready shows the reset line; dismissing hides it for the stretched week.
  await use(page.getByRole("link", { name: "Ready" }));
  await expect(page.getByText("Time for your weekly reset")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Not this week" }));
  await expect(page.getByText("Time for your weekly reset")).toHaveCount(0);

  // Finishing a reset in the stretched week names its real first day and the new next reset day.
  await use(page.getByRole("link", { name: "More" }));
  // The lists move up when "Loading counts…" goes, so tap only once it has.
  await expect(page.getByText("Loading counts…")).toHaveCount(0);
  await use(page.getByRole("link", { name: /Weekly reset/ }));
  await use(page.getByRole("button", { name: "Start" }));
  await expect(
    page.getByText(
      `You're reset. It counts for the week of ${weekdayDay(stretchedStart, today)}. The next one is ${weekdayDay(nextStart, today)}.`,
    ),
  ).toBeVisible();
});
