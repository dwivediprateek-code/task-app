import { expect, test } from "./app-test.ts";
import { aFreshEmail, signUpByHand } from "./setup.ts";

async function catchByHand(page: import("@playwright/test").Page, words: string) {
  const box = page.getByLabel("Catch a thought");
  await box.fill(words);
  await box.press("Enter");
}

test("AC-001.2 signing out ends this browser's session, and Back shows no thoughts", async ({
  page,
  expectAccessible,
}) => {
  const email = await signUpByHand(page);
  await catchByHand(page, "A private thought");
  await expect(page.getByText("A private thought")).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await expectAccessible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("A private thought")).toHaveCount(0);
});

test("AC-001.2 if signing out can't reach the server, it says so and offers Try again", async ({
  page,
}) => {
  await signUpByHand(page);
  await page.getByRole("link", { name: "Settings" }).click();

  await page.route("**/api/session", async (route) => {
    if (route.request().method() === "DELETE") return route.abort();
    return route.continue();
  });
  await page.getByRole("button", { name: "Sign out" }).click();

  await expect(page.getByText("You're still signed in.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.unroute("**/api/session");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("AC-001.11 signing out with unsaved thoughts asks first, and discards on request", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await catchByHand(page, "Keep this");
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("button", { name: "Stay signed in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out and discard" })).toBeVisible();
  await expectAccessible();

  await page.getByRole("button", { name: "Stay signed in" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Sign out and discard" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("AC-001.11 a session that ended opens sign-in in place and saves waiting thoughts once", async ({
  page,
}) => {
  const email = await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await catchByHand(page, "Wait for me");
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();

  // The session ends, as when it runs out or another tab signs out.
  await page.context().clearCookies();
  // Let the next try reach the server, which finds no session.
  await page.unroute("**/api/tasks");
  await page.getByRole("button", { name: "Try again" }).click();

  // Sign-in opens where the page was, with the count above the form.
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(
    page.getByText(
      "1 thought is waiting. Signing in to the same account saves it. Signing in to another account discards it.",
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/unsorted$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("Wait for me")).toHaveCount(1);
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
});

test("AC-001.11 signing in to another account discards waiting thoughts", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await catchByHand(page, "Not for anyone else");

  const other = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  const otherEmail = aFreshEmail();
  await signUpByHand(await other.newPage(), otherEmail, "a different horse");
  await other.close();

  await page.context().clearCookies();
  // Let the next try reach the server, which finds no session.
  await page.unroute("**/api/tasks");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.getByLabel("Email").fill(otherEmail);
  await page.getByLabel("Password", { exact: true }).fill("a different horse");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await expect(page.getByText("Not for anyone else")).toHaveCount(0);
  void email;
});
