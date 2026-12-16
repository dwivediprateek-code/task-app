import { shortDay } from "../../src/shared/dates.ts";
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

test("AC-005.1 Ready is overdue, then today, then later by day, then none", async ({
  page,
  expectAccessible,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  const today = await todayOn(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");

  await fileByRequest(page, { words: "No date", placeId: computer.id });
  const later = await fileByRequest(page, { words: "Later", placeId: computer.id });
  const todayTask = await fileByRequest(page, { words: "Today", placeId: computer.id });
  const overdue = await fileByRequest(page, { words: "Overdue", placeId: computer.id });
  await setDates(page, later.id, { dueOn: addDays(today, 30) });
  await setDates(page, todayTask.id, { dueOn: today });
  await setDates(page, overdue.id, { dueOn: addDays(today, -10) });

  await page.goto("/ready");
  const words = page.locator(".ready-place").first().locator(".ready-words");
  await expect(words).toHaveText(["Overdue", "Today", "Later", "No date"]);
  const text = page.locator(".ready-place").first();
  await expect(
    text.getByText(`overdue since ${shortDay(addDays(today, -10), today)}`),
  ).toBeVisible();
  await expect(text.getByText("due today", { exact: true })).toBeVisible();
  await expect(text.getByText(`due ${shortDay(addDays(today, 30), today)}`)).toBeVisible();
  // AC-005.1: overdue is more than a colour.
  await expect(text.locator(".date-overdue")).toHaveText(/overdue/);
  await expectAccessible();
});

test("AC-005.1 a closed place on a phone says what is overdue or due today", async ({
  page,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  const today = await todayOn(page);
  const places = await placesOn(page);
  const computer = places[0];
  const calls = places[1];
  if (!computer || !calls) throw new Error("the default places are missing");

  await fileByRequest(page, { words: "On the computer", placeId: computer.id });
  const overdue = await fileByRequest(page, {
    words: "Call them back",
    placeId: calls.id,
  });
  await setDates(page, overdue.id, { dueOn: addDays(today, -1) });

  await page.goto("/ready");
  const band = page.getByRole("button", { name: /Calls/ });
  await expect(band).toBeVisible();
  await expect(band).toContainText("1 overdue");

  await band.tap();
  await expect(page.getByText("Call them back")).toBeVisible();
  await expect(
    page.getByText(`overdue since ${shortDay(addDays(today, -1), today)}`),
  ).toBeVisible();
});

test("AC-005.3 a task waiting for a day appears in Ready on that day", async ({ page }) => {
  await signUpByHand(page);
  // Start from UTC: the device's own zone can be a day ahead of UTC (India after midnight),
  // and the second half below relies on UTC being no earlier than the starting day.
  await changeTimeZone(page, "UTC");
  const base = await todayOn(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");

  // Two zones around the day, so one of them says a different day whatever the real clock says.
  await changeTimeZone(page, "Pacific/Kiritimati");
  const ahead = await todayOn(page);
  const zone = ahead > base ? "Pacific/Kiritimati" : "Pacific/Pago_Pago";
  await changeTimeZone(page, zone);
  const zoneToday = await todayOn(page);

  const task = await fileByRequest(page, { words: "Waiting for its day", placeId: computer.id });

  if (zoneToday > base) {
    // It waits for the day that has started on the other side of the date line.
    await setDates(page, task.id, { bringBackOn: zoneToday });
    await changeTimeZone(page, "UTC");
    await page.goto("/ready");
    await expect(page.getByText("Waiting for its day")).toHaveCount(0);

    await changeTimeZone(page, zone);
    await page.reload();
    await expect(page.getByText("Waiting for its day")).toBeVisible();
    return;
  }

  // Its day is the one behind, so it waits here until UTC catches up.
  await setDates(page, task.id, { bringBackOn: base });
  await page.goto("/ready");
  await expect(page.getByText("Waiting for its day")).toHaveCount(0);

  await changeTimeZone(page, "UTC");
  await page.reload();
  await expect(page.getByText("Waiting for its day")).toBeVisible();
});

test("AC-005.1 focus moves on when a dated task leaves Ready", async ({ page, use }, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  const today = await todayOn(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");

  const first = await fileByRequest(page, { words: "First dated", placeId: computer.id });
  await fileByRequest(page, { words: "Second", placeId: computer.id });
  await setDates(page, first.id, { dueOn: addDays(today, 3) });

  await page.goto("/ready");
  const tick = page.locator(`[data-ready-task="${first.id}"] .ready-tick`);
  await tick.focus();
  await use(tick);
  // The ticked row stays for the Undo window, then leaves and focus moves on.
  await expect(page.getByText("First dated")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("[data-ready-task] .ready-tick").first()).toBeFocused();
});
