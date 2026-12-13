import { expect, test } from "./app-test.ts";
import { signUpByHand } from "./setup.ts";

test("AC-001.9 N catches, G then U goes to Unsorted, and ? lists the shortcuts", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expectAccessible();

  await page.keyboard.press("g");
  await page.keyboard.press("u");
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Catch a thought")).toBeVisible();
  await expect(dialog.getByText("Go to Unsorted")).toBeVisible();
  await expect(dialog.getByText("Show this list")).toBeVisible();
  // Only what works so far is promised.
  await expect(dialog.getByText("Ready")).toHaveCount(0);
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
  await page.getByRole("link", { name: "Settings" }).click();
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
