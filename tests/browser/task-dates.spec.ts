import { shortDay } from "../../src/shared/dates.ts";
import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  fileByRequest,
  moveByRequest,
  placesOn,
  signUpByHand,
  todayOn,
} from "./setup.ts";

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function saveChanges(
  page: import("@playwright/test").Page,
  use: (control: import("@playwright/test").Locator) => Promise<void>,
): Promise<void> {
  const saved = page.waitForResponse(
    (answer) => answer.request().method() === "PATCH" && /\/api\/tasks\//.test(answer.url()),
  );
  await use(page.getByRole("button", { name: "Save changes" }));
  await saved;
  // The screen re-enables its buttons a moment after the answer, so the next press isn't lost.
  await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();
}

async function readyTask(page: import("@playwright/test").Page, words: string): Promise<string> {
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { words, placeId: computer.id });
  return task.id;
}

test("AC-005.6 a task's dates can be set, changed and removed", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const id = await readyTask(page, "Dated task");
  await page.goto(`/tasks/${id}`);
  await expect(page.getByRole("group", { name: "Dates" })).toBeVisible();

  const due = page.getByLabel("Due", { exact: true });
  const bringBack = page.getByLabel("Bring back on");
  await due.fill(addDays(today, 30));
  await bringBack.fill(addDays(today, 6));
  await saveChanges(page, use);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(addDays(today, 30));
  await expect(page.getByLabel("Bring back on")).toHaveValue(addDays(today, 6));

  await page.getByLabel("Due", { exact: true }).fill(addDays(today, 40));
  await saveChanges(page, use);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(addDays(today, 40));

  const dates = page.getByRole("group", { name: "Dates" });
  await dates.getByRole("button", { name: "Remove" }).first().click();
  await dates.getByRole("button", { name: "Remove" }).first().click();
  await saveChanges(page, use);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Bring back on")).toHaveValue("");
});

test("AC-005.7 a bring back day must be ahead, and focus moves to it", async ({ page }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const id = await readyTask(page, "Refused day");
  await page.goto(`/tasks/${id}`);

  await page.getByLabel("Bring back on").fill(today);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Choose a day after today.")).toBeVisible();
  await expect(page.getByLabel("Bring back on")).toBeFocused();
  await expect(page.getByLabel("Bring back on")).toHaveValue(today);
});

test("AC-005.7 a due date moved before the bring back day says so, then drops it", async ({
  page,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const id = await readyTask(page, "Due moves earlier");
  await page.goto(`/tasks/${id}`);

  await page.getByLabel("Due", { exact: true }).fill(addDays(today, 30));
  await page.getByLabel("Bring back on").fill(addDays(today, 20));
  await page.getByLabel("Due", { exact: true }).fill(addDays(today, 10));
  // Leaving the due field settles it, and the message says what the next save will do.
  await page.getByLabel("Note").focus();
  await expect(
    page.getByText(
      `It's due before ${shortDay(addDays(today, 20), today)}, so it won't come back then.`,
    ),
  ).toBeVisible();

  await saveChanges(page, (control) => control.click());
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(addDays(today, 10));
  await expect(page.getByLabel("Bring back on")).toHaveValue("");
});

test("AC-005.12 a failed save keeps the dates and offers Try again", async ({ page }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const id = await readyTask(page, "Kept when it fails");
  await page.goto(`/tasks/${id}`);
  const due = addDays(today, 30);

  await page.route("**/api/tasks/*", (route) => {
    if (route.request().method() === "PATCH") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Due", { exact: true }).fill(due);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Couldn't save. Your edits are still here.")).toBeVisible();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(due);

  await page.unroute("**/api/tasks/*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(due);
});

test("AC-005.8 moving and restoring say what happened to the days", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const id = await catchByRequest(page, "Moved with a day");
  await moveByRequest(page, id, "later", { placeId: computer.id });
  await page.goto(`/tasks/${id}`);
  const bringBack = addDays(today, 6);
  await page.getByLabel("Due", { exact: true }).fill(addDays(today, 30));
  await page.getByLabel("Bring back on").fill(bringBack);
  await saveChanges(page, use);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await use(page.getByRole("button", { name: "Make ready" }));
  await expect(
    page.getByText(`It's ready now, so it won't come back on ${shortDay(bringBack, today)}.`),
  ).toBeVisible();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue(addDays(today, 30));

  // Handing it over drops a day that is still ahead, and says so.
  await page.getByLabel("Bring back on").fill(bringBack);
  await use(page.getByRole("button", { name: "Save changes" }));
  await page.getByRole("button", { name: "With someone" }).click();
  await page.getByLabel("Name").fill("Sam");
  await page.getByRole("button", { name: "Hand it over" }).click();
  await expect(
    page.getByText(`It's with Sam, so it won't come back on ${shortDay(bringBack, today)}.`),
  ).toBeVisible();
});

test("AC-005.8 restoring from Trash says it is coming back", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const id = await readyTask(page, "Trash and back");
  await page.goto(`/tasks/${id}`);
  const bringBack = addDays(today, 6);
  await page.getByLabel("Bring back on").fill(bringBack);
  await saveChanges(page, use);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await use(page.getByRole("button", { name: "Move to Trash" }));
  // Restore can first draw disabled while the move settles, and a key press then is lost.
  await expect(page.getByRole("button", { name: "Restore" })).toBeEnabled();
  await use(page.getByRole("button", { name: "Restore" }));
  await expect(
    page.getByText(`It's in Coming back until ${shortDay(bringBack, today)}.`),
  ).toBeVisible();
});

test("AC-005.12 a save says the task came back while it was open", async ({ page }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const id = await catchByRequest(page, "Open while it returns");
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  await moveByRequest(page, id, "later", { placeId: computer.id });
  await page.goto(`/tasks/${id}`);
  // The form has opened as a Later task, so its save knows what it was when it opened.
  await expect(page.getByText("It comes back to Unsorted that day, to sort again.")).toBeVisible();

  // Today's day arrives, and another request brings the task back to Unsorted.
  await page.evaluate(
    async ({ taskId, today }) => {
      await fetch("/test/dates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ taskId, bringBackOn: today }),
      });
    },
    { taskId: id, today },
  );
  // Any request with the page's account brings it back; this is the one a list makes.
  await todayOn(page);

  await page.getByLabel("First step").fill("Typed while it returned");
  await saveChanges(page, (control) => control.click());
  await expect(
    page.getByText("Its day came, so it's back in Unsorted. Nothing was saved."),
  ).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveValue("Typed while it returned");
  await expect(page.getByRole("link", { name: "Go to Unsorted" })).toBeVisible();
});

test("AC-005.7 a half-typed day is refused, never saved as no day", async ({ page }) => {
  await signUpByHand(page);
  const id = await readyTask(page, "Half typed");
  await page.goto(`/tasks/${id}`);

  const due = page.getByLabel("Due", { exact: true });
  await due.click();
  await page.keyboard.type("12");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Enter a real day between 2000 and 2099.")).toBeVisible();
  await expect(page.getByLabel("Due", { exact: true })).toBeFocused();

  await page.reload();
  await expect(page.getByLabel("Due", { exact: true })).toHaveValue("");
});

test("AC-005.12 a move says the task came back while its page was open", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const id = await catchByRequest(page, "Open while a move happens");
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  await moveByRequest(page, id, "later", { placeId: computer.id });
  await page.goto(`/tasks/${id}`);
  await expect(page.getByText("It comes back to Unsorted that day, to sort again.")).toBeVisible();

  await page.evaluate(
    async ({ taskId, today }) => {
      await fetch("/test/dates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ taskId, bringBackOn: today }),
      });
    },
    { taskId: id, today },
  );
  await todayOn(page);

  await use(page.getByRole("button", { name: "Make ready" }));
  await expect(
    page.getByText("Its day came, so it's back in Unsorted. Nothing was saved."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Unsorted" })).toBeVisible();
});
