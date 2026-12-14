import { addDays } from "../../src/shared/day.ts";
import { resetDay, weekStart } from "../../src/shared/reset-weeks.ts";
import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  fileByRequest,
  openSettings,
  placesOn,
  setResetState,
  signUpByHand,
  startResetByRequest,
  todayOn,
} from "./setup.ts";

async function signedUpLongAgo(page: Parameters<typeof todayOn>[0]): Promise<void> {
  await setResetState(page, { signUpOn: addDays(await todayOn(page), -8) });
}

test("AC-006.9 Ready says the time has come, or to carry on", async ({ page, use }) => {
  await signUpByHand(page);
  await signedUpLongAgo(page);
  await page.goto("/ready");
  await expect(page.getByText("Time for your weekly reset")).toBeVisible();

  await catchByRequest(page, "A loose end");
  await startResetByRequest(page);
  await page.goto("/ready");
  await expect(page.getByText("Carry on with your weekly reset")).toBeVisible();
  await use(page.getByRole("link", { name: "Carry on with your weekly reset" }));
  await expect(page.getByText("Step 1 of 5. Your place is saved.")).toBeVisible();
});

test("AC-006.9 the line sits beside an empty Ready", async ({ page }) => {
  await signUpByHand(page);
  await signedUpLongAgo(page);
  await page.goto("/ready");
  await expect(page.getByText("Nothing is ready")).toBeVisible();
  await expect(page.getByText("Time for your weekly reset")).toBeVisible();
});

test("AC-006.9 dismissing hides it on both browsers", async ({ page, use }) => {
  await signUpByHand(page);
  await signedUpLongAgo(page);

  const other = await page.context().newPage();
  await other.goto("/ready");
  await expect(other.getByText("Time for your weekly reset")).toBeVisible();

  await page.goto("/ready");
  await use(page.locator("button").filter({ hasText: "Not this week" }));
  await expect(page.getByText("Time for your weekly reset")).toHaveCount(0);

  await other.bringToFront();
  await other.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(other.getByText("Time for your weekly reset")).toHaveCount(0);
  await other.close();
});

test("AC-006.9 it goes once a reset counts for the week", async ({ page, use }) => {
  await signUpByHand(page);
  await signedUpLongAgo(page);
  await page.goto("/reset");
  await use(page.getByRole("button", { name: "Start" }));
  await page.goto("/ready");
  await expect(page.getByText("Time for your weekly reset")).toHaveCount(0);
  await expect(page.getByText("Carry on with your weekly reset")).toHaveCount(0);
});

test("AC-006.10 Settings shows the measure, and shows nothing before the first sort", async ({
  page,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  await expect(page.getByText(/Resets finished:/)).toHaveCount(0);

  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  await fileByRequest(page, { original: "A first sort", placeId: place.id });
  await openSettings(page);
  await expect(page.getByText("Resets finished: 0 of 1 week")).toBeVisible();

  const today = await todayOn(page);
  const thisWeek = weekStart(today, resetDay);
  await setResetState(page, {
    firstWeek: addDays(thisWeek, -14),
    countedWeeks: [addDays(thisWeek, -14), thisWeek],
  });
  await page.goto("/settings");
  await expect(page.getByText("Resets finished: 2 of 3 weeks")).toBeVisible();
});

test("AC-006.9 nothing is shown if the line can't load", async ({ page }) => {
  await signUpByHand(page);
  await signedUpLongAgo(page);
  await page.route("**/api/resets/summary", (route) => route.abort());
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByText("Time for your weekly reset")).toHaveCount(0);
});
