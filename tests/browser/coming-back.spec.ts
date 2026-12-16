import { shortDay } from "../../src/shared/dates.ts";
import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  fileByRequest,
  moveByRequest,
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

async function readyTask(
  page: import("@playwright/test").Page,
  words: string,
  placeId: string,
): Promise<string> {
  const task = await fileByRequest(page, { words, placeId });
  return task.id;
}

test("AC-005.5 Coming back is soonest first, says where each returns, and opens to it", async ({
  page,
  use,
  expectAccessible,
}, testInfo) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");

  const soon = await readyTask(page, "Soon back", computer.id);
  const laterTask = await catchByRequest(page, "Back to sort");
  await moveByRequest(page, laterTask, "later", { placeId: computer.id });
  await setDates(page, soon, { dueOn: addDays(today, 30), bringBackOn: addDays(today, 5) });
  await setDates(page, laterTask, { bringBackOn: addDays(today, 2) });

  await page.goto("/more");
  await expect(page.getByRole("link", { name: /Coming back/ })).toContainText("2");
  await use(page.getByRole("link", { name: /Coming back/ }));

  await expect(page.getByRole("heading", { name: "Coming back" })).toBeVisible();
  const rows = page.locator(".list-words");
  await expect(rows).toHaveText(["Back to sort", "Soon back"]);
  await expect(page.locator(".list-meta").first()).toContainText("to sort again");
  await expect(page.locator(".list-meta").nth(1)).toContainText("in Ready");
  await expect(page.locator(".list-meta").nth(1)).toContainText(
    `due ${shortDay(addDays(today, 30), today)}`,
  );
  await expectAccessible();

  // It opens to its own page and closes back to Coming back.
  await use(page.getByRole("link", { name: "Soon back" }));
  await expect(page.getByRole("heading", { name: "Soon back" })).toBeVisible();
  if (testInfo.project.name.startsWith("desktop")) {
    await expect(page.getByRole("complementary", { name: "Coming back tasks" })).toBeVisible();
  }
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Coming back" })).toBeVisible();

  // The Later one is still in Later, and says the day it comes back.
  await page.goto("/later");
  await expect(page.getByText("Back to sort")).toBeVisible();
  await expect(page.locator(`[data-list-task="${laterTask}"] .list-meta`)).toContainText("back");
});

test("AC-005.5 an empty list and a failed load read as the other lists do", async ({ page }) => {
  await signUpByHand(page);
  await page.route(/state=coming_back/, (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await page.goto("/more");
  await page.getByRole("link", { name: /Coming back/ }).click();
  await expect(page.getByText("Couldn't load this list.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute(/state=coming_back/);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Nothing is coming back.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Unsorted" })).toBeVisible();
});

test("AC-005.8 Done and Trash never call a task overdue", async ({ page }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const past = addDays(today, -10);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");

  const done = await readyTask(page, "Done with a past day", computer.id);
  await setDates(page, done, { dueOn: past });
  await moveByRequest(page, done, "done");
  const trashed = await readyTask(page, "Trashed with a past day", computer.id);
  await setDates(page, trashed, { dueOn: past });
  await moveByRequest(page, trashed, "trashed");

  await page.goto("/done");
  await expect(page.locator(`[data-list-task="${done}"] .list-meta`)).toContainText(
    `due ${shortDay(past, today)}`,
  );
  await expect(page.locator(`[data-list-task="${done}"]`)).not.toContainText("overdue");

  await page.goto("/trash");
  await expect(page.locator(`[data-list-task="${trashed}"] .list-meta`)).toContainText(
    `due ${shortDay(past, today)}`,
  );
  await expect(page.locator(`[data-list-task="${trashed}"]`)).not.toContainText("overdue");
});

test("AC-005.8 restoring from Trash says where the task went", async ({ page }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");

  const comingBack = await readyTask(page, "Back later", computer.id);
  await setDates(page, comingBack, { bringBackOn: addDays(today, 6) });
  await moveByRequest(page, comingBack, "trashed");

  const oldDay = await catchByRequest(page, "Its day has come");
  await moveByRequest(page, oldDay, "later", { placeId: computer.id });
  await moveByRequest(page, oldDay, "trashed");
  // Its day has passed while it sat in Trash, so restoring it makes it a loose end.
  await setDates(page, oldDay, { bringBackOn: today });

  await page.goto("/trash");
  await page
    .locator(`[data-list-task="${comingBack}"]`)
    .getByRole("button", { name: "Restore" })
    .click();
  await expect(page.getByText(/It's in Coming back until/)).toBeVisible();

  await page
    .locator(`[data-list-task="${oldDay}"]`)
    .getByRole("button", { name: "Restore" })
    .click();
  await expect(page.getByText("Its day has come, so it's in Unsorted.")).toBeVisible();
});
