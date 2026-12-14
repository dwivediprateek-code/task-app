import { bringBackWords, shortDay } from "../../src/shared/dates.ts";
import { expect, test } from "./app-test.ts";
import { catchByRequest, listByRequest, signUpByHand, todayOn } from "./setup.ts";

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function cardWithDates(
  page: import("@playwright/test").Page,
  use: (control: import("@playwright/test").Locator) => Promise<void>,
  dates: { due: string; bringBack: string },
): Promise<void> {
  await use(page.getByRole("button", { name: "Add a date" }));
  await page.getByLabel("Due", { exact: true }).fill(dates.due);
  await page.getByLabel("Bring back on").fill(dates.bringBack);
}

test("AC-005.2 File it saves both dates, and the next card starts closed", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const due = addDays(today, 30);
  const bringBack = addDays(today, 6);
  await catchByRequest(page, "First card");
  await catchByRequest(page, "Second card");
  await page.goto("/sort");

  const addDate = page.getByRole("button", { name: "Add a date" });
  await expect(addDate).toHaveAttribute("aria-expanded", "false");
  await cardWithDates(page, use, { due, bringBack });
  await use(page.getByRole("radio", { name: "Computer" }));
  await use(page.getByRole("button", { name: "File it" }));

  // AC-005.2: the notice uses the same words as everywhere: 2 to 6 days is a weekday.
  await expect(
    page.getByText(`Filed in Computer, ${bringBackWords(bringBack, today)}.`),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a date" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByLabel("Due", { exact: true })).toHaveCount(0);
  await expectAccessible();

  // A task whose day is ahead is out of Ready and waits in Coming back.
  expect((await listByRequest(page, "ready")).some((task) => task.words === "First card")).toBe(
    false,
  );
  const coming = await listByRequest(page, "coming_back");
  const filed = coming.find((task) => task.words === "First card");
  expect(filed).toMatchObject({ dueOn: due, bringBackOn: bringBack });
});

test("AC-005.2 Keep for later and Already done save the dates", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const due = addDays(today, 30);
  const bringBack = addDays(today, 6);
  await catchByRequest(page, "Kept card");
  await catchByRequest(page, "Done card");
  await page.goto("/sort");

  await cardWithDates(page, use, { due, bringBack });
  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Keep for later" }));
  await expect(
    page.getByText(`Kept for later, ${bringBackWords(bringBack, today)}.`),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a date" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  // The next card starts closed, so the dates are asked for again.
  await use(page.getByRole("button", { name: "Add a date" }));
  await page.getByLabel("Due", { exact: true }).fill(addDays(today, 40));
  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Already done" }));

  const later = (await listByRequest(page, "later")).find((task) => task.words === "Kept card");
  expect(later).toMatchObject({ dueOn: due, bringBackOn: bringBack });
  const done = (await listByRequest(page, "done")).find((task) => task.words === "Done card");
  expect(done).toMatchObject({ dueOn: addDays(today, 40) });
});

test("AC-005.2 Delete ignores the dates", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  await catchByRequest(page, "Deleted card");
  await page.goto("/sort");
  await cardWithDates(page, use, { due: addDays(today, 30), bringBack: addDays(today, 6) });
  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Delete" }));

  const trashed = (await listByRequest(page, "trashed")).find(
    (task) => task.words === "Deleted card",
  );
  expect(trashed).toMatchObject({ dueOn: null, bringBackOn: null });
});

test("AC-005.2 Someone else drops the bring back day, and switching back keeps it", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const due = addDays(today, 30);
  const bringBack = addDays(today, 6);
  await catchByRequest(page, "Handed over with dates");
  await page.goto("/sort");

  await cardWithDates(page, use, { due, bringBack });
  await use(page.getByRole("radio", { name: "Someone else", exact: true }));
  await expect(
    page.getByText(
      `Someone else will have it, so it won't come back on ${shortDay(bringBack, today)}.`,
    ),
  ).toBeVisible();

  await use(page.getByRole("radio", { name: "Me", exact: true }));
  await expect(page.getByText("Someone else will have it", { exact: false })).toHaveCount(0);
  await expect(page.getByLabel("Bring back on")).toHaveValue(bringBack);

  await use(page.getByRole("radio", { name: "Someone else", exact: true }));
  await page.getByLabel("Name").fill("Sam");
  await use(page.getByRole("button", { name: "File it" }));

  const withOthers = (await listByRequest(page, "with_others")).find(
    (task) => task.words === "Handed over with dates",
  );
  expect(withOthers).toMatchObject({ dueOn: due, bringBackOn: null });
});

test("AC-005.2 typing a day's number never chooses a place", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  await catchByRequest(page, "Digits stay digits");
  await page.goto("/sort");

  await use(page.getByRole("button", { name: "Add a date" }));
  await page.getByLabel("Due", { exact: true }).click();
  await page.keyboard.type("2027");
  await expect(page.getByRole("radio", { name: "Calls" })).not.toBeChecked();
  await expect(page.getByRole("radio", { name: "Errands" })).not.toBeChecked();
  expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("AC-005.2 a date alone counts as a change, so leaving asks first", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  await catchByRequest(page, "Only a date");
  await page.goto("/sort");

  await use(page.getByRole("button", { name: "Add a date" }));
  await page.getByLabel("Due", { exact: true }).fill(addDays(today, 30));
  await use(page.getByRole("button", { name: "Stop" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Discard what you changed?")).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(addDays(today, 30));
});

test("AC-005.2 Undo reopens the card with the dates I had set", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const due = addDays(today, 30);
  const bringBack = addDays(today, 6);
  await catchByRequest(page, "Undo the dates");
  await page.goto("/sort");

  await cardWithDates(page, use, { due, bringBack });
  await use(page.getByRole("radio", { name: "Computer" }));
  await use(page.getByRole("button", { name: "File it" }));
  await use(page.getByRole("button", { name: "Undo" }));

  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(due);
  await expect(page.getByLabel("Bring back on")).toHaveValue(bringBack);
});

test("AC-005.2 with the dates open on a phone, File it is still in reach", async ({
  page,
  use,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  const today = await todayOn(page);
  await catchByRequest(page, "Phone card");
  await page.goto("/sort");
  await cardWithDates(page, use, {
    due: addDays(today, 30),
    bringBack: addDays(today, 6),
  });

  const file = page.getByRole("button", { name: "File it" });
  const box = await file.boundingBox();
  const height = page.viewportSize()?.height ?? 0;
  expect(box).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height + 1);
});

test("AC-005.2 a date refused on the card says so beside the field", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  await catchByRequest(page, "Refused on the card");
  await page.goto("/sort");
  await use(page.getByRole("button", { name: "Add a date" }));
  await page.getByLabel("Due", { exact: true }).fill(today);
  await page.getByLabel("Bring back on").fill(addDays(today, -1));
  await use(page.getByRole("radio", { name: "Computer" }));
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("Choose a day after today.")).toBeVisible();
  await expect(page.getByLabel("Bring back on")).toBeFocused();
});
