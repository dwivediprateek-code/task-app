import { expect, test } from "./app-test.ts";
import { aFreshEmail, openSettings, signUpByHand } from "./setup.ts";

async function signInByHand(
  page: import("@playwright/test").Page,
  email: string,
  password = "correct horse",
) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.getByRole("link", { name: /Unsorted/ }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
}

/** The second tab in the same browser: signs out this account, then makes another. */
async function switchTabToNewAccount(page: import("@playwright/test").Page): Promise<string> {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  const discard = page.getByRole("button", { name: "Sign out and discard" });
  await page.getByRole("heading", { name: "Sign in" }).or(discard).waitFor();
  if (await discard.isVisible()) await discard.click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  return signUpByHand(page, aFreshEmail(), "another horse");
}

test("AC-001.12 a second tab signing in to another account hides this one and discards what is typed", async ({
  page,
}) => {
  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("Saved by the first account");
  await box.press("Enter");
  await expect(page.getByText("Saved by the first account")).toBeVisible();

  const second = await page.context().newPage();
  await switchTabToNewAccount(second);

  // Doing something in this tab finds the browser on another account.
  await box.fill("For the first account only");
  await box.press("Enter");
  await expect(
    page.getByRole("heading", { name: "This browser is signed in to another account" }),
  ).toBeVisible();
  await expect(page.getByText(/unsaved thought will be discarded/)).toHaveCount(0);
  await expect(page.getByText("Saved by the first account")).toHaveCount(0);

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await expect(page.getByText("For the first account only")).toHaveCount(0);
  await second.close();
});

test("AC-001.12 signing out also finds the other account", async ({ page }) => {
  await signUpByHand(page);
  await openSettings(page);

  const second = await page.context().newPage();
  await switchTabToNewAccount(second);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "This browser is signed in to another account" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Settings" })).toHaveCount(0);
  await second.close();
});

test("AC-001.12 if the browser is back on the first account, this page carries on", async ({
  page,
}) => {
  const email = await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  const box = page.getByLabel("Catch a thought");
  await box.fill("Still mine");
  await box.press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  // Wait until the thought is written to the shared device before another tab signs out.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open("taskapp");
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const database = request.result;
              const count = database.transaction("thoughts").objectStore("thoughts").count();
              count.onsuccess = () => {
                resolve(count.result);
                database.close();
              };
              count.onerror = () => reject(count.error);
            };
          }),
      ),
    )
    .toBe(1);

  // The second tab goes to another account, then comes back to this one.
  const second = await page.context().newPage();
  await switchTabToNewAccount(second);
  await second.goto("/settings");
  await second.getByRole("button", { name: "Sign out" }).click();
  await expect(second.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signInByHand(second, email);
  await second.close();

  // This page was never hidden, and its thought saves now.
  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("Still mine")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "This browser is signed in to another account" }),
  ).toHaveCount(0);
});
