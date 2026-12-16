import { expect, test } from "./app-test.ts";
import { signUpByHand } from "./setup.ts";

test("AC-001.5 typing a thought clears the box, keeps focus and counts it", async ({
  page,
  hasTouch,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("Buy milk");

  if (hasTouch) {
    await page.getByRole("button", { name: "Add" }).tap();
  } else {
    await box.press("Enter");
  }

  await expect(page.getByText("Buy milk")).toBeVisible();
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expectAccessible();
});

test("AC-001.5 input with nothing else does nothing", async ({ page }) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("   ");
  await box.press("Enter");
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
});

test("AC-001.5 Shift with Enter starts a new line", async ({ page }) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("First line");
  await box.press("Shift+Enter");
  await box.pressSequentially("second line");
  await expect(box).toHaveValue("First line\nsecond line");
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
});

test("AC-001.5 finishing a word with Enter in a Japanese keyboard adds nothing", async ({
  page,
}) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("にほんご");
  await box.evaluate((element) =>
    element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, isComposing: true }),
    ),
  );
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await expect(box).toHaveValue("にほんご");
});

test("AC-001.6 a first line and a note sit behind Note", async ({ page, hasTouch }) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("Buy milk\nfrom the corner shop");
  await box.press("Enter");

  await expect(page.getByText("Buy milk")).toBeVisible();
  const summary = page.getByText("Note", { exact: true });
  if (hasTouch) await summary.tap();
  else await summary.click();
  await expect(page.getByText("from the corner shop")).toBeVisible();
});

test("AC-001.6 a note that is too long stays in the box and says how much to remove", async ({
  page,
}) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  const text = `Buy milk\n${"n".repeat(10_001)}`;
  await box.fill(text);
  await box.press("Enter");

  await expect(page.getByText("Shorten the note by 1 character.")).toBeVisible();
  await expect(box).toHaveValue(text);
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
});

test("AC-010.1 a thought caught offline waits on the device, then saves once", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });

  const box = page.getByLabel("Catch a thought");
  await box.fill("A thought that fails");
  await box.press("Enter");

  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expectAccessible();
  await expect(box).toHaveValue("");

  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("A thought that fails")).toHaveCount(1);
});

test("AC-001.7 Enter pressed twice makes one thought", async ({ page }) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("Only once");
  await box.press("Enter");
  await box.press("Enter");

  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("Only once")).toHaveCount(1);
});
