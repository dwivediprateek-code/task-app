import { expect, test } from "./app-test.ts";

test("the screen, server and database work together", async ({ page, use, expectAccessible }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Nothing to do yet" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Connected");
  await expectAccessible();

  const answer = page.waitForResponse("**/api/health");
  await use(page.getByRole("button", { name: "Check again" }));
  expect((await answer).ok()).toBe(true);
  await expect(page.getByRole("status")).toHaveText("Connected");
});

test("a lost connection is said in words", async ({ page }) => {
  await page.route("**/api/health", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Not connected", { timeout: 15_000 });
});
