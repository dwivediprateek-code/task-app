import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./app-test.ts";
import { aResetAt, fileByRequest, placesOn, signUpByHand, waitForHeading } from "./setup.ts";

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

/** AC-011.7: an error is ink on coral, in a box with room around its words. */
async function expectAttentionBox(box: Locator) {
  await expect(box).toHaveCSS("background-color", "rgb(240, 143, 120)");
  await expect(box).toHaveCSS("padding", "12px");
}

test("AC-011.7 AC-011.11 a wrong password on Sign in is said in the coral box", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  const box = page.locator(".account-problem");
  await expect(box).toBeVisible();
  await expectAttentionBox(box);
});

test("AC-011.7 AC-011.11 a sign out that fails is said in the coral box", async ({ page }) => {
  await signUpByHand(page);
  await page.goto("/settings");
  await page.route("**/api/session", (route) =>
    route.request().method() === "DELETE" ? route.abort() : route.continue(),
  );
  await page.getByRole("button", { name: "Sign out" }).click();
  const box = page.locator(".settings-problem[role=alert]");
  await expect(box).toBeVisible();
  await expectAttentionBox(box);
});

test("AC-011.7 AC-011.11 a task on a phone in the dark has no slab behind it", async ({
  page,
  hasTouch,
}) => {
  if (!hasTouch) return;
  await page.emulateMedia({ colorScheme: "dark" });
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const task = await fileByRequest(page, { original: "Water the plants", placeId: place.id });
  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 20, 23)");
  await expect(page.locator(".task-panel")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("AC-011.6 AC-011.7 a reset step on a phone keeps the screen's margins and scrolls as one", async ({
  page,
  hasTouch,
}) => {
  if (!hasTouch) return;
  await signUpByHand(page);
  await aResetAt(page, 3);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");
  await expect(page.getByRole("button", { name: "Add step" })).toBeVisible();

  const width = page.viewportSize()?.width ?? 0;
  for (const part of [
    page.getByRole("link", { name: "Back" }),
    page.getByRole("heading", { name: "Give every project a next step", level: 2 }),
  ]) {
    const box = await part.boundingBox();
    if (!box) throw new Error(`${part} isn't on the screen`);
    expect.soft(box.x, `${part} from the left`).toBeGreaterThanOrEqual(12);
    expect.soft(box.x + box.width, `${part} from the right`).toBeLessThanOrEqual(width - 12);
  }

  // The form is not a scroll box of its own: the whole step scrolls.
  const clipped = await page
    .locator(".reset-step-body")
    .evaluate((body) => body.scrollHeight - body.clientHeight);
  expect(clipped, "pixels of step 3 hidden inside its body").toBeLessThanOrEqual(1);
});
