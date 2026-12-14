import { expect, test } from "./app-test.ts";
import { openSettings, signUpByHand } from "./setup.ts";

test("AC-001.9 N catches, G then U goes to Unsorted, and ? lists the shortcuts", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  await expectAccessible();

  await page.keyboard.press("g");
  await page.keyboard.press("u");
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();

  await page.keyboard.press("g");
  await page.keyboard.press("p");
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();

  await openSettings(page);
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Catch a thought")).toBeVisible();
  await expect(dialog.getByText("Sort loose ends")).toBeVisible();
  await expect(dialog.getByText("Go to Ready")).toBeVisible();
  await expect(dialog.getByText("Go to Unsorted")).toBeVisible();
  await expect(dialog.getByText("Go to Projects")).toBeVisible();
  await expect(dialog.getByText("File the card")).toBeVisible();
  await expect(dialog.getByText("Choose a place on a card")).toBeVisible();
  await expect(dialog.getByText("Show this list")).toBeVisible();
  // Only what works so far is promised.
  await expect(dialog.getByText("Weekly reset")).toHaveCount(0);
  await expectAccessible();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await page.keyboard.press("n");
  await expect(page.getByLabel("Catch a thought")).toBeFocused();
});

test("AC-001.9 shortcuts do nothing while typing", async ({ page }) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.click();
  await page.keyboard.type("n?gu");
  await expect(box).toHaveValue("n?gu");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("AC-001.9 the switch turns every shortcut off on this device", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  const toggle = page.getByRole("checkbox", {
    name: "Keyboard shortcuts on this device",
  });
  await expect(toggle).toBeChecked();
  await expectAccessible();

  await toggle.click();
  await expect(toggle).not.toBeChecked();

  // Kept after a reload, on this device only.
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Keyboard shortcuts on this device" }),
  ).not.toBeChecked();

  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("n");
  await expect(page.getByLabel("Catch a thought")).not.toBeFocused();

  await page.getByRole("checkbox", { name: "Keyboard shortcuts on this device" }).check();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("AC-002.13 S sorts and G then R opens Ready", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await page.keyboard.press("s");
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  // The shortcut listener is re-registered after the route changes.
  await page.waitForTimeout(100);

  await page.keyboard.press("g");
  await page.keyboard.press("r");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
});

test("AC-002.13 S, G and N do nothing while typing", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("");
  await box.pressSequentially("sgrn");
  await expect(box).toHaveValue("sgrn");
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
});

test("AC-002.13 S, G and N do nothing while a card has changes", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("A loose end");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("A loose end")).toBeVisible();
  await page.getByRole("link", { name: "Start sorting" }).click();
  await page.getByLabel("First step").fill("Changed on purpose");
  await page.keyboard.press("s");
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("r");
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  await page.keyboard.press("n");
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
});

test("AC-002.13 the shortcut switch also turns the numbers off", async ({ page }, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await openSettings(page);
  await page.getByRole("checkbox", { name: "Keyboard shortcuts on this device" }).click();
  await page.getByLabel("Catch a thought").fill("Needs sorting");
  await page.getByLabel("Catch a thought").press("Enter");
  await page.goto("/sort");
  await page.keyboard.press("2");
  await expect(page.getByRole("radio", { name: "Calls" })).not.toBeChecked();
});

test("AC-002.13 1 to 8 choose a place, and Ctrl with Enter files the card", async ({
  page,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("Keyboard only");
  await page.getByLabel("Catch a thought").press("Enter");
  await page.getByRole("link", { name: "Start sorting" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeVisible();
  const words = page.getByLabel("First step");
  await words.fill("Keyboard only");
  await words.press("Tab");
  await page.keyboard.press("2");
  await expect(page.getByRole("radio", { name: "Calls" })).toBeChecked();

  // While typing, a number is just a number, and the place stays.
  await words.focus();
  await words.fill("");
  await words.pressSequentially("abc3");
  await expect(words).toHaveValue("abc3");
  await expect(page.getByRole("radio", { name: "Calls" })).toBeChecked();
  await words.fill("Keyboard only");

  await words.press("Control+Enter");
  await expect(page.getByText("All sorted")).toBeVisible();
  await page.getByRole("link", { name: "Go to Ready" }).click();
  await expect(page.getByText("Keyboard only")).toBeVisible();
});
