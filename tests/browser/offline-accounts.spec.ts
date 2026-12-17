import { expect, test } from "./app-test.ts";
import { aFreshEmail, openSettings, passwordLinkSecretFor, signUpByHand } from "./setup.ts";

const refuseAnswer = {
  status: 400,
  contentType: "application/json",
  headers: { "taskapp-version": "test" },
  body: JSON.stringify({ code: "refused" }),
};

async function storeCount(
  page: import("@playwright/test").Page,
  storeName: "thoughts" | "copies" | "meta",
): Promise<number> {
  return page.evaluate(
    (storeName) =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(storeName)) {
            database.close();
            resolve(0);
            return;
          }
          const count = database.transaction(storeName).objectStore(storeName).count();
          count.onsuccess = () => {
            resolve(count.result);
            database.close();
          };
          count.onerror = () => reject(count.error);
        };
      }),
    storeName,
  );
}

async function hasSavedAccount(page: import("@playwright/test").Page): Promise<boolean> {
  return page.evaluate(
    () =>
      new Promise<boolean>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const count = database.transaction("meta").objectStore("meta").count("account");
          count.onsuccess = () => {
            resolve(count.result > 0);
            database.close();
          };
          count.onerror = () => reject(count.error);
        };
      }),
  );
}

async function signUpElsewhere(
  browser: import("@playwright/test").Browser,
  baseURL: string | undefined,
  email = aFreshEmail(),
  password = "another horse",
): Promise<string> {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  await signUpByHand(await context.newPage(), email, password);
  await context.close();
  return email;
}

test("AC-010.4 signing out with waiting or refused thoughts asks first and discards everything on request", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  let mode: "refuse" | "offline" = "refuse";
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (mode === "refuse") return route.fulfill(refuseAnswer);
    return route.abort();
  });
  const box = page.getByLabel("Catch a thought");
  await box.fill("Refused one");
  await box.press("Enter");
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  mode = "offline";
  await box.fill("Waiting one");
  await box.press("Enter");
  await expect(page.getByText("1 thought waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(2);

  await openSettings(page);
  await use(page.getByRole("button", { name: "Sign out" }));
  await expect(page.getByRole("button", { name: "Stay signed in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out and discard" })).toBeVisible();
  await expectAccessible();
  await use(page.getByRole("button", { name: "Stay signed in" }));
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  expect(await storeCount(page, "thoughts")).toBe(2);

  await use(page.getByRole("button", { name: "Sign out" }));
  await use(page.getByRole("button", { name: "Sign out and discard" }));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.4 signing out with no connection says still signed in and keeps every thought until Try again succeeds", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Keep across sign-out");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(1);

  await openSettings(page);
  await page.route("**/api/session", async (route) => {
    if (route.request().method() === "DELETE") return route.abort();
    return route.continue();
  });
  await use(page.getByRole("button", { name: "Sign out" }));
  await use(page.getByRole("button", { name: "Sign out and discard" }));
  await expect(page.getByText("You're still signed in. Couldn't reach the server.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  expect(await storeCount(page, "thoughts")).toBe(1);

  await page.unroute("**/api/session");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.5 a session that ended shows the waiting notice without naming the account, and the same account sends the thought", async ({
  page,
  use,
}) => {
  const email = await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("For my account");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(1);

  await page.context().clearCookies();
  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  const notice = page.locator(".account-waiting");
  await expect(notice).toHaveText(
    "1 thought is waiting. Sign in to the same account to send it. Signing in to another account discards it.",
  );
  await expect(notice).not.toContainText(email);
  await expect(page.getByLabel("Catch a thought")).toHaveCount(0);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await use(page.getByRole("button", { name: "Sign in" }));
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(page.getByText("For my account", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.5 signing in to another account removes the waiting thought from the device first and never shows or sends it", async ({
  page,
  browser,
  baseURL,
  use,
}) => {
  const email = await signUpByHand(page);
  const otherEmail = await signUpElsewhere(browser, baseURL);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Only for the first account");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(1);

  await page.context().clearCookies();
  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.locator(".account-waiting")).not.toContainText(email);

  await page.getByLabel("Email").fill(otherEmail);
  await page.getByLabel("Password", { exact: true }).fill("another horse");
  await use(page.getByRole("button", { name: "Sign in" }));
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await expect(page.getByText("Only for the first account", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Only for the first account", { exact: true })).toHaveCount(0);
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.5 signing up shows the waiting notice and removes the waiting thought before the new account can see it", async ({
  page,
  use,
}) => {
  const email = await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Before signing up");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(1);

  await page.context().clearCookies();
  await page.unroute("**/api/tasks");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  const notice = page.locator(".account-waiting");
  await expect(notice).toContainText("1 thought is waiting.");
  await expect(notice).not.toContainText(email);

  const newEmail = aFreshEmail();
  await page.getByLabel("Email").fill(newEmail);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await use(page.getByRole("button", { name: "Create account" }));
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByText("Before signing up", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: /Unsorted/ }).click();
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.5 a new-password link for the same account sends waiting thoughts", async ({
  page,
  use,
}) => {
  const email = await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Same account reset");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(1);
  await page.unroute("**/api/tasks");

  const secret = await passwordLinkSecretFor(page, email);
  await page.goto(`/new-password#${secret}`);
  await expect(page.getByText(`For ${email}`)).toBeVisible();
  const notice = page.locator(".account-waiting");
  await expect(notice).toContainText("1 thought is waiting.");
  await expect(notice).not.toContainText(email);
  await page.getByLabel("New password").fill("a brand new password");
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await page.getByRole("link", { name: "Unsorted (1)" }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByText("Same account reset", { exact: true })).toHaveCount(1);
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.5 a new-password link for another account removes waiting thoughts before that account can see them", async ({
  page,
  browser,
  baseURL,
  use,
}) => {
  const email = await signUpByHand(page);
  const otherEmail = await signUpElsewhere(browser, baseURL, aFreshEmail(), "other horse");
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Not for the reset account");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(1);
  await page.unroute("**/api/tasks");

  const secret = await passwordLinkSecretFor(page, otherEmail);
  await page.goto(`/new-password#${secret}`);
  await expect(page.getByText(`For ${otherEmail}`)).toBeVisible();
  const notice = page.locator(".account-waiting");
  await expect(notice).toContainText("1 thought is waiting.");
  await expect(notice).not.toContainText(email);
  await expect(notice).not.toContainText(otherEmail);
  await page.getByLabel("New password").fill("another new password");
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByText("Not for the reset account", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: /Unsorted/ }).click();
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.5 offline, the sign-in form says it is offline, cannot send, and becomes usable within 60 seconds of the connection returning", async ({
  page,
  use,
}) => {
  const email = await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Waiting offline");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => storeCount(page, "thoughts")).toBe(1);

  await page.context().clearCookies();
  await page.unroute("**/api/tasks");
  // Let the server first say the session ended, so the device no longer has a saved account.
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("1 thought is waiting.", { exact: false })).toBeVisible();
  // AC-010.7: asked once, not waited for. Sign-in only shows once the device is clear, so closing
  // or leaving the page now leaves nothing for an offline reopen to show.
  expect(await storeCount(page, "copies")).toBe(0);
  expect(await hasSavedAccount(page)).toBe(false);
  let sessionGets = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === "/api/session") {
      sessionGets += 1;
    }
  });
  await page.route("**/api/session", async (route) => {
    if (route.request().method() === "GET") return route.abort();
    return route.continue();
  });
  await page.clock.install();
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("You're offline. Connect to sign in.")).toBeVisible();
  await expect(page.locator(".account-waiting")).toHaveText(
    "1 thought is waiting. Sign in to the same account to send it. Signing in to another account discards it.",
  );
  await expect(page.locator(".account-waiting")).not.toContainText(email);
  const signIn = page.getByRole("button", { name: "Sign in" });
  await expect(signIn).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByLabel("Catch a thought")).toHaveCount(0);

  const beforeClick = sessionGets;
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await signIn.dispatchEvent("click");
  await page.waitForTimeout(50);
  expect(sessionGets).toBe(beforeClick);

  await page.unroute("**/api/session");
  await page.clock.runFor(61_000);
  await expect(page.getByText("You're offline. Connect to sign in.")).toHaveCount(0);
  await expect(signIn).not.toHaveAttribute("aria-disabled", "true");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await use(signIn);
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.getByRole("link", { name: "Unsorted (1)" }).click();
  await expect(page.getByText("Waiting offline", { exact: true })).toHaveCount(1);
  await expect.poll(() => storeCount(page, "thoughts")).toBe(0);
});

test("AC-010.5 sign-in and sign-up already open go offline in place when the connection drops, and recover", async ({
  page,
  context,
}) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  const signIn = page.getByRole("button", { name: "Sign in" });
  await expect(signIn).not.toHaveAttribute("aria-disabled", "true");

  await context.setOffline(true);
  // The app finds out from its next check, here the browser's own hint.
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("You're offline. Connect to sign in.")).toBeVisible();
  await expect(signIn).toHaveAttribute("aria-disabled", "true");

  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await expect(page.getByText("You're offline. Connect to sign in.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );

  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("You're offline. Connect to sign in.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create account" })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
});
