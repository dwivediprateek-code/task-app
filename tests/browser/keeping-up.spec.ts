import { expect, test } from "./app-test.ts";
import { signUpByHand } from "./setup.ts";

async function catchOn(page: import("@playwright/test").Page, words: string) {
  const box = page.getByLabel("Catch a thought");
  await box.fill(words);
  await box.press("Enter");
  await expect(page.getByText(words)).toBeVisible();
}

test("AC-001.8 a thought from the other device appears within 60 seconds", async ({ page }) => {
  await page.clock.install();
  await signUpByHand(page);

  // Something half typed waits in this box and must not be lost or moved.
  const box = page.getByLabel("Catch a thought");
  await box.fill("Half typed, not sent");
  await expect(box).toBeFocused();

  const other = await page.context().newPage();
  await other.goto("/unsorted");
  await catchOn(other, "From the other device");
  await other.close();

  await page.clock.fastForward(60_000);

  await expect(page.getByText("From the other device")).toBeVisible();
  await expect(box).toHaveValue("Half typed, not sent");
  await expect(box).toBeFocused();
});

test("AC-001.8 a failed check keeps the list and says it may be out of date", async ({ page }) => {
  await page.clock.install();
  await signUpByHand(page);
  await catchOn(page, "Already loaded");

  await page.route("**/api/tasks?state=unsorted", (route) => route.abort());
  await page.clock.fastForward(60_000);

  await expect(page.getByText("This list may be out of date.")).toBeVisible();
  await expect(page.getByText("Already loaded")).toBeVisible();

  await page.unroute("**/api/tasks?state=unsorted");
  await page.clock.fastForward(60_000);
  await expect(page.getByText("This list may be out of date.")).toHaveCount(0);
});

test("AC-001.8 with nothing loaded yet it says so and offers Try again", async ({ page }) => {
  await page.route("**/api/tasks?state=unsorted", (route) => route.abort());
  await signUpByHand(page);

  await expect(page.getByText("Couldn't load your thoughts.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.unroute("**/api/tasks?state=unsorted");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No thoughts yet. Type one above.")).toBeVisible();
});
