import type { Page } from "@playwright/test";
import { expect, test } from "./app-test.ts";
import { fileByRequest, placesOn, signUpByHand } from "./setup.ts";

/** AC-011.6: no link is the browser's blue, and only a link inside a sentence is underlined. */
async function expectPlainLinks(page: Page) {
  const wrong = await page.locator("a[href]").evaluateAll((links) =>
    links
      .filter((link) => link.getClientRects().length > 0)
      .flatMap((link) => {
        const style = getComputedStyle(link);
        const words = link.textContent?.trim() ?? "";
        const sentence = link.closest("p");
        const inSentence = !!sentence && sentence.textContent?.trim() !== words;
        const found: string[] = [];
        if (style.color === "rgb(0, 0, 238)" || style.color === "rgb(85, 26, 139)") {
          found.push(`"${words}" is the browser's blue`);
        }
        if (!inSentence && style.textDecorationLine.includes("underline")) {
          found.push(`"${words}" is underlined`);
        }
        return found;
      }),
  );
  expect(wrong).toEqual([]);
}

test("AC-011.7 each section of Settings is a card", async ({ page, expectAccessible }) => {
  await signUpByHand(page);
  await page.goto("/settings");
  for (const name of [
    "Places",
    "Weekly reset",
    "Time zone",
    "Account",
    "Home Screen",
    "Keyboard shortcuts",
  ]) {
    const heading = page.getByRole("heading", { name, level: 2 });
    const card = heading.locator("..");
    await expect(card).toHaveClass(/\bcard\b/);
    await expect(card).toHaveCSS("background-color", "rgb(244, 245, 247)");
    await expect(card).toHaveCSS("border-radius", "16px");
  }
  await expect(page.getByText("Loading places…")).toHaveCount(0);
  await expectAccessible();
});

test("AC-011.6 the tasks beside a task's panel are whole-width rows", async ({
  page,
  hasTouch,
}) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { original: "Water the plants", placeId: place.id });
  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  await expectPlainLinks(page);
  // AC-011.7: a phone shows the task alone, as before.
  if (hasTouch) return;

  const link = page.locator(".task-siblings a", { hasText: "Water the plants" });
  const inner = await link.boundingBox();
  const outer = await link.locator("..").boundingBox();
  if (!inner || !outer) throw new Error("the row isn't on the screen");
  expect(inner.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(outer.width - inner.width)).toBeLessThanOrEqual(2);
  await expect(link).toHaveCSS("background-color", "rgb(246, 208, 111)");
});

test("AC-011.6 a task that isn't there offers a quiet button to Ready", async ({ page }) => {
  await signUpByHand(page);
  await page.goto("/tasks/019a0000-0000-7000-8000-000000000000");
  await expect(page.getByRole("link", { name: "Go to Ready" })).toHaveClass(/button-quiet/);
  await expectPlainLinks(page);
});

test("AC-011.6 the weekly reset's way back is a quiet button", async ({ page, hasTouch }) => {
  await signUpByHand(page);
  await page.goto("/reset");
  await expect(page.getByRole("heading", { name: "Weekly reset" })).toBeVisible();
  if (!hasTouch) {
    await expect(page.getByRole("link", { name: "Back to Ready" })).toHaveClass(/button-quiet/);
  }
  await expectPlainLinks(page);
});

test("AC-011.6 sign in and sign up keep the underline only on the link inside a sentence", async ({
  page,
}) => {
  for (const [path, name] of [
    ["/sign-in", "Create an account"],
    ["/sign-up", "Sign in"],
  ] as const) {
    await page.goto(path);
    const link = page.getByRole("link", { name });
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    await expect(link).toHaveCSS("color", "rgb(27, 41, 56)");
    await expectPlainLinks(page);
  }
});

test("AC-011.6 Sign in on its own, on Choose a new password, is a quiet button", async ({
  page,
}) => {
  await page.goto("/new-password");
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveClass(/button-quiet/);
  await expectPlainLinks(page);
});
