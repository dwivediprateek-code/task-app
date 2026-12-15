import { expect, test } from "./app-test.ts";
import { aFreshEmail, passwordLinkSecretFor, signUpByHand } from "./setup.ts";

async function createAccountElsewhere(
  browser: import("@playwright/test").Browser,
  baseURL: string | undefined,
  email = aFreshEmail(),
  password = "correct horse",
): Promise<string> {
  const setUp = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  await signUpByHand(await setUp.newPage(), email, password);
  await setUp.close();
  return email;
}

test("AC-007.5 a reset link in one tab moves a tab on another account to AC-001.12's screen", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  try {
    const first = await context.newPage();
    await signUpByHand(first, aFreshEmail(), "another horse");
    await expect(first.getByRole("heading", { name: "Unsorted" })).toBeVisible();

    const emailA = await createAccountElsewhere(browser, baseURL);
    const secret = await passwordLinkSecretFor(first, emailA);
    const second = await context.newPage();
    await second.goto(`/new-password#${secret}`);
    await expect(second.getByText(`For ${emailA}`)).toBeVisible();
    await second.getByLabel("New password").fill("a brand new password");
    await second.getByRole("button", { name: "Save password" }).click();
    await expect(second.getByRole("heading", { name: "Ready" })).toBeVisible();

    // The first tab was opened for the other account, so its next request finds the swap.
    await first.bringToFront();
    await expect(first.getByRole("heading", { name: "Unsorted" })).toBeVisible();
    await first.getByLabel("Catch a thought").fill("For the first account only");
    await first.getByLabel("Catch a thought").press("Enter");
    await expect(
      first.getByRole("heading", { name: "This browser is signed in to another account" }),
    ).toBeVisible();
    await expect(first.getByText("1 unsaved thought will be discarded.")).toBeVisible();
  } finally {
    await context.close();
  }
});

test("AC-007.5 a tab on the same account carries on and saves a thought whose save was held during the swap", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  try {
    const first = await context.newPage();
    const email = await signUpByHand(first, aFreshEmail(), "correct horse");
    await expect(first.getByRole("heading", { name: "Unsorted" })).toBeVisible();
    const secret = await passwordLinkSecretFor(first, email);

    const gate: { release: () => void } = { release: () => undefined };
    const held = new Promise<void>((resolve) => {
      gate.release = () => resolve();
    });
    const started: { mark: () => void } = { mark: () => undefined };
    const whenHeld = new Promise<void>((resolve) => {
      started.mark = () => resolve();
    });
    let firstSave = true;
    await first.route("**/api/tasks", async (route) => {
      if (route.request().method() === "POST" && firstSave) {
        firstSave = false;
        started.mark();
        await held;
        return route.continue();
      }
      return route.continue();
    });

    await first.getByLabel("Catch a thought").fill("Held through the swap");
    await first.getByLabel("Catch a thought").press("Enter");
    await whenHeld;

    const second = await context.newPage();
    await second.goto(`/new-password#${secret}`);
    await expect(second.getByText(`For ${email}`)).toBeVisible();
    await second.getByLabel("New password").fill("a brand new password");
    await second.getByRole("button", { name: "Save password" }).click();
    await expect(second.getByRole("heading", { name: "Ready" })).toBeVisible();

    gate.release();
    await first.bringToFront();
    await expect(first.getByRole("heading", { name: "Unsorted" })).toBeVisible();
    await expect(first.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
    await expect(first.getByText("Held through the swap")).toBeVisible();
    await expect(first.getByText("Not saved", { exact: true })).toHaveCount(0);
    await expect(
      first.getByRole("heading", { name: "This browser is signed in to another account" }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});
