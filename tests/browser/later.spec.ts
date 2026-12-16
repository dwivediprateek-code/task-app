import { expect, test } from "./app-test.ts";
import { catchByRequest, moveByRequest, placesOn, signUpByHand } from "./setup.ts";

async function keepForLater(
  page: import("@playwright/test").Page,
  words: string,
  placeId?: string,
) {
  const id = await catchByRequest(page, words);
  await moveByRequest(page, id, "later", placeId ? { placeId } : {});
  return id;
}

test("AC-003.5 Later is newest first, and Make ready uses its place", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  await keepForLater(page, "Caught first");
  await keepForLater(page, "Caught last", computer.id);
  await page.goto("/later");
  await expect(page.getByRole("heading", { name: "Later" })).toBeVisible();
  const words = page.locator(".list-words");
  await expect(words).toHaveText(["Caught last", "Caught first"]);
  await expectAccessible();

  await use(page.getByRole("button", { name: "Make ready" }).first());
  await expect(page.getByText("Caught last")).toHaveCount(0);
  await page.goto("/ready");
  await expect(page.getByText("Caught last")).toBeVisible();
});

test("AC-003.5 Make ready without a place asks, and Delete moves it to Trash", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await keepForLater(page, "Needs a place");
  await keepForLater(page, "Throw this later");
  await page.goto("/later");
  const needsPlace = page.locator("[data-list-task]").filter({ hasText: "Needs a place" });
  const throwAway = page.locator("[data-list-task]").filter({ hasText: "Throw this later" });

  await use(needsPlace.getByRole("button", { name: "Make ready" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("radio", { name: "Calls" }).click({ force: true });
  await expect(needsPlace).toHaveCount(0);

  await use(throwAway.getByRole("button", { name: "Delete" }));
  await expect(throwAway).toHaveCount(0);
  await page.goto("/trash");
  await expect(page.getByText("Throw this later")).toBeVisible();
});

test("AC-003.5 an empty Later and a failed load say so", async ({ page }) => {
  await signUpByHand(page);
  await page.route("**/api/tasks?state=later", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await page.goto("/later");
  await expect(page.getByText("Couldn't load this list.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute("**/api/tasks?state=later");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Nothing is kept for later.")).toBeVisible();
});

test("AC-003.9 G then L opens Later on a desktop", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await page.getByRole("heading", { name: "Unsorted" }).click();
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expect(page.getByRole("heading", { name: "Later" })).toBeVisible();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog").getByText("Go to Later")).toBeVisible();
});
