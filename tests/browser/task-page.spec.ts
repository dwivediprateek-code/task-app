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
