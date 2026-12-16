import { uuidv7 } from "uuidv7";
import { expect, test } from "./app-test.ts";
import { catchByRequest, moveByRequest, placesOn, signUpByHand } from "./setup.ts";

async function laterTask(page: import("@playwright/test").Page, words: string, note = "") {
  const id = await catchByRequest(page, words, note);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  await moveByRequest(page, id, "later", { placeId: computer.id });
  return { id, placeId: computer.id };
}

test("AC-003.8 a task is a page on a phone and a panel beside its list on a desktop", async ({
  page,
  expectAccessible,
}, testInfo) => {
  await signUpByHand(page);
  const { id } = await laterTask(page, "Open my task", "Read https://example.com/x");
  await page.goto("/later");
  await page.getByRole("link", { name: "Open my task" }).click();
  await expect(page.getByRole("heading", { name: "Open my task" })).toBeVisible();
  if (testInfo.project.name.startsWith("desktop")) {
    await expect(page.getByRole("heading", { name: "Later" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Later tasks" })).toBeVisible();
  }
  const link = page.getByRole("link", { name: "https://example.com/x" });
  await expect(link).toHaveAttribute("href", "https://example.com/x");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expectAccessible();

  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Later" })).toBeVisible();
  await expect(page.locator(`[data-list-task="${id}"] .list-words`)).toBeFocused();
});

test("AC-003.8 focus stays where the person put it when the list refreshes", async ({ page }) => {
  await page.clock.install();
  await signUpByHand(page);
  const { id, placeId } = await laterTask(page, "Open my task");
  await page.goto("/later");
  await page.getByRole("link", { name: "Open my task" }).click();
  await expect(page.getByRole("heading", { name: "Open my task" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Later" })).toBeVisible();

  // Closing puts focus on the row, and the person moves on to its button.
  const makeReady = page
    .locator(`[data-list-task="${id}"]`)
    .getByRole("button", { name: "Make ready" });
  await makeReady.focus();
  await expect(makeReady).toBeFocused();

  // Another device adds a task, and this list refreshes on its own.
  const other = await page.context().newPage();
  await other.goto("/later");
  const added = await catchByRequest(other, "From the other device");
  await moveByRequest(other, added, "later", { placeId });
  await other.close();
  await page.clock.runFor(60_000);

  await expect(page.getByText("From the other device")).toBeVisible();
  await expect(makeReady).toBeFocused();
});

test("AC-003.8 words, note and place can be changed, and a failed save keeps them", async ({
  page,
}) => {
  await signUpByHand(page);
  const { id } = await laterTask(page, "Old details", "old note");
  await page.goto(`/tasks/${id}`);
  await expect(page.getByRole("heading", { name: "Old details" })).toBeVisible();

  await page.getByLabel("First step").fill("New details");
  await page.getByLabel("Note").fill("new note https://example.com/y");
  await page.getByRole("radio", { name: "Calls" }).check({ force: true });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("First step")).toHaveValue("New details");
  await expect(page.getByLabel("Note")).toHaveValue("new note https://example.com/y");
  await expect(page.getByRole("radio", { name: "Calls" })).toBeChecked();

  await page.route("**/api/tasks/*", (route) => {
    if (route.request().method() === "PATCH") return route.abort();
    return route.continue();
  });
  await page.getByLabel("First step").fill("Kept when it fails");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Not saved.")).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveValue("Kept when it fails");
});

test("AC-003.8 changing the state, including handing it over", async ({ page }) => {
  await signUpByHand(page);
  const { id } = await laterTask(page, "Move my state");
  await page.goto(`/tasks/${id}`);

  await page.getByRole("button", { name: "Make ready" }).click();
  await expect(page.getByRole("heading", { name: "Move my state" })).toBeVisible();
  await page.getByRole("button", { name: "With someone" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Name").fill("Sam");
  await page.getByRole("button", { name: "Hand it over" }).click();
  // AC-003.8: the task screen shows who has it, and no place it cannot have.
  await expect(page.getByText("With Sam", { exact: false })).toBeVisible();
  await expect(page.getByLabel("What you're waiting for")).toHaveValue("Move my state");
  await expect(page.getByRole("radio", { name: "Anywhere" })).toHaveCount(0);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "With others" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Move my state" })).toBeVisible();
  await expect(page.getByText("Sam", { exact: false })).toBeVisible();
});

test("AC-003.8 a missing task says not found", async ({ page }) => {
  await signUpByHand(page);
  await page.goto(`/tasks/${uuidv7()}`);
  await expect(page.getByRole("heading", { name: "Task not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Ready" })).toBeVisible();
});

test("AC-003.8 a refused field says so in words, not a code", async ({ page, use }) => {
  await signUpByHand(page);
  const { id } = await laterTask(page, "Words not codes");
  await page.goto(`/tasks/${id}`);
  await page.route("**/api/tasks/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 422,
          contentType: "application/json",
          headers: { "taskapp-version": "test" },
          body: JSON.stringify({ code: "invalid", fields: { placeId: "not_allowed" } }),
        })
      : route.fallback(),
  );
  await page.getByLabel("First step").fill("Words not codes, changed");
  await use(page.getByRole("button", { name: "Save changes" }));
  await expect(page.getByText("This task can't have a place yet.")).toBeVisible();
  await expect(page.getByText("not_allowed")).toHaveCount(0);
  await page.unroute("**/api/tasks/*");
});

test("AC-003.8 restoring a task Trash has already emptied says it is gone", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const id = await catchByRequest(page, "Purged before its time");
  await moveByRequest(page, id, "trashed");
  await page.goto(`/tasks/${id}`);
  await page.route("**/api/tasks/*/restore", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "not_found" }),
    }),
  );
  await use(page.getByRole("button", { name: "Restore" }));
  await expect(page.getByText("It's gone. Trash keeps things for 30 days.")).toBeVisible();
  await page.unroute("**/api/tasks/*/restore");
});
