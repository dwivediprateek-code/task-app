import { expect, test } from "./app-test.ts";
import { aFreshEmail, signUpByHand } from "./setup.ts";

test("AC-001.1 someone can create an account and land on Unsorted", async ({
  page,
  expectAccessible,
}) => {
  await page.goto("/sign-up");

  // The notice is said before anyone types.
  await expect(
    page.getByText("Whoever runs this computer can read what you store here."),
  ).toBeVisible();
  await expectAccessible();

  const email = aFreshEmail();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expectAccessible();

  // Opening sign-in or sign-up while signed in goes to Unsorted.
  for (const address of ["/sign-in", "/sign-up"]) {
    await page.goto(address);
    await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  }
});

test("AC-001.1 a used email says so, and offers sign-in", async ({ page, browser, baseURL }) => {
  const email = aFreshEmail();
  const other = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  await signUpByHand(await other.newPage(), email);
  await other.close();

  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email.toUpperCase());
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("That email already has an account.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("AC-001.1 pressing the button twice makes one account", async ({ page }) => {
  let created = 0;
  page.on("response", (response) => {
    if (
      response.url().endsWith("/api/accounts") &&
      response.request().method() === "POST" &&
      response.status() === 201
    ) {
      created += 1;
    }
  });

  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(aFreshEmail());
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  // Two submits in one moment, before the screen can disable itself.
  await page.evaluate(() => {
    const form = document.querySelector("form");
    form?.requestSubmit();
    form?.requestSubmit();
  });

  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  expect(created).toBe(1);
});

test("AC-001.1 a badly formed email or short password is said beside the field", async ({
  page,
  expectAccessible,
}) => {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill("not an email");
  await page.getByLabel("Password", { exact: true }).fill("nine char");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("Enter an email address like name@example.com")).toBeVisible();
  await expect(page.getByText("Use 10 to 128 characters")).toBeVisible();
  // Nothing typed is lost.
  await expect(page.getByLabel("Email")).toHaveValue("not an email");
  await expectAccessible();
});

test("AC-001.2 someone can sign in", async ({ page, browser, baseURL }) => {
  const email = aFreshEmail();
  const setUp = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  await signUpByHand(await setUp.newPage(), email, "correct horse");
  await setUp.close();

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
});

test("AC-001.2 a wrong password says so and keeps what was typed", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = aFreshEmail();
  const setUp = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  await signUpByHand(await setUp.newPage(), email, "correct horse");
  await setUp.close();

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong horse");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByText("That email and password don't match.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);
});

test("a lost connection is said in words, with a way to try again", async ({ page }) => {
  await page.route("**/api/session", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Not connected", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("AC-001.3 someone is still signed in after the browser is closed", async ({
  page,
  browser,
  baseURL,
}) => {
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("Still here tomorrow");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Still here tomorrow")).toBeVisible();

  // Save the browser's cookies, then open a fresh browser with only those.
  const closedAndReopened = await page.context().storageState();
  const reopened = await browser.newContext({
    storageState: closedAndReopened,
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  const fresh = await reopened.newPage();
  await fresh.goto("/unsorted");
  await expect(fresh.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(fresh.getByText("Still here tomorrow")).toBeVisible();
  await reopened.close();
});
