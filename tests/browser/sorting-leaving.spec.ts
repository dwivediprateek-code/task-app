import { expect, test } from "./app-test.ts";
import { catchByRequest, signUpByHand } from "./setup.ts";

async function twoLooseEnds(page: import("@playwright/test").Page) {
  await signUpByHand(page);
  await catchByRequest(page, "First thought");
  await catchByRequest(page, "Second thought");
  await page.goto("/sort");
  await expect(page.getByLabel("First step")).toHaveValue("First thought");
}

test("AC-002.4 skipped ones return oldest first next time, and the ending says how many", async ({
  page,
  use,
}) => {
  await twoLooseEnds(page);
  await use(page.getByRole("button", { name: "Skip" }));
  await expect(page.getByLabel("First step")).toHaveValue("Second thought");
  await use(page.getByRole("button", { name: "Skip" }));
  await expect(page.getByText("2 skipped. They're back in Unsorted.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Ready" })).toBeVisible();

  await page.goto("/ready");
  await expect(page.getByText("Nothing is ready")).toBeVisible();
  await page.goto("/sort");
  await expect(page.getByLabel("First step")).toHaveValue("First thought");
});

test("AC-002.4 opening sorting with nothing to sort shows All sorted", async ({ page }) => {
  await signUpByHand(page);
  await page.goto("/sort");
  await expect(page.getByText("All sorted")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Ready" })).toBeVisible();
});

test("AC-002.4 Skip on a changed card asks first, and Keep editing keeps it", async ({
  page,
  use,
}) => {
  await twoLooseEnds(page);
  await page.getByLabel("First step").fill("Changed first step");
  await use(page.getByRole("button", { name: "Skip" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Keep editing")).toBeVisible();
  await use(page.getByRole("button", { name: "Keep editing" }));
  await expect(page.getByLabel("First step")).toHaveValue("Changed first step");

  await use(page.getByRole("button", { name: "Skip" }));
  await use(page.getByRole("button", { name: "Discard" }));
  await expect(page.getByLabel("First step")).toHaveValue("Second thought");
});

test("AC-002.4 Stop on a changed card asks first, and Discard leaves sorting", async ({
  page,
  use,
}) => {
  await twoLooseEnds(page);
  await page.getByLabel("First step").fill("Changed first step");
  await use(page.getByRole("button", { name: "Stop" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await use(page.getByRole("button", { name: "Keep editing" }));
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  await expect(page.getByRole("dialog")).not.toBeVisible();

  await use(page.getByRole("button", { name: "Stop" }));
  await use(page.getByRole("button", { name: "Discard" }));
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
});

test("AC-002.4 Back on a changed card asks first", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await catchByRequest(page, "Changed and left");
  await page.goto("/unsorted");
  await page.getByRole("link", { name: "Start sorting" }).click();
  await expect(page.getByLabel("First step")).toHaveValue("Changed and left");
  await page.getByLabel("First step").fill("Changed");

  await page.goBack();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();

  await page.goBack();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
});

test("AC-002.4 a menu link on a changed card asks first", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await twoLooseEnds(page);
  await page.getByLabel("First step").fill("Changed");
  await page.getByRole("link", { name: "Ready" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();

  await page.getByRole("link", { name: "Ready" }).click();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
});
