import { expect, test } from "./app-test.ts";
import { aResetAt, catchByRequest, openSettings, signUpByHand, waitForHeading } from "./setup.ts";

// D-136: the four look changes the owner chose in the v1 polish.

test("Stop sits beside a reset step's heading", async ({ page }) => {
  await signUpByHand(page);
  await aResetAt(page, 3);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");

  const heading = await page
    .locator("h2", { hasText: "Give every project a next step" })
    .boundingBox();
  const stop = await page.getByRole("button", { name: "Stop" }).boundingBox();
  if (!heading || !stop) throw new Error("the heading or Stop isn't on the screen");
  expect(stop.x).toBeGreaterThanOrEqual(heading.x + heading.width);
  expect(stop.y).toBeLessThan(heading.y + heading.height);
  expect(stop.y + stop.height).toBeGreaterThan(heading.y);
});

test("a phone's sorting buttons line up with the fields", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await signUpByHand(page);
  await catchByRequest(page, "Book flights");
  await page.goto("/sort");

  const field = await page.getByLabel("First step").boundingBox();
  const skip = await page.getByRole("button", { name: "Skip" }).boundingBox();
  const file = await page.getByRole("button", { name: "File it" }).boundingBox();
  if (!field || !skip || !file) throw new Error("the card isn't on the screen");
  expect(Math.abs(skip.x - field.x)).toBeLessThan(1);
  expect(Math.abs(file.x + file.width - (field.x + field.width))).toBeLessThan(1);
});

test("a dropdown is drawn by the app, with its own arrow", async ({ page }) => {
  await signUpByHand(page);
  await openSettings(page);
  const select = page.getByLabel("Reset day");
  await expect(select).toHaveCSS("appearance", "none");
  await expect(select).toHaveCSS("background-image", /linear-gradient/);
});

test("the shortcut list lines up, and a range's dash isn't a key", async ({ page }) => {
  await signUpByHand(page);
  await openSettings(page);
  const list = page.getByRole("main").locator(".shortcut-list");
  await expect(list.locator("kbd", { hasText: "8" })).toBeVisible();
  await expect(list.locator("kbd", { hasText: "–" })).toHaveCount(0);

  const lefts = await list
    .locator("li > span:last-child")
    .evaluateAll((words) => words.map((word) => Math.round(word.getBoundingClientRect().left)));
  expect(new Set(lefts).size).toBe(1);
});
