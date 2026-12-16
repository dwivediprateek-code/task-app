import { expect, test } from "./app-test.ts";
import { openSettings, signUpByHand } from "./setup.ts";

const changedMessage = "Password changed. Your other devices are signed out.";
const wrongCurrent = "That isn't your current password.";
const lengthMessage = "Use 10 to 128 characters";
const unconfirmed =
  "Couldn't confirm the change. Your password may already have changed, so try the new one as your current password.";
const pausedMessage = "Too many tries. Try again in 15 minutes.";

test("AC-007.1 changing the password signs out another browser and keeps its waiting thought", async ({
  page,
  browser,
  baseURL,
  use,
  expectAccessible,
}) => {
  const email = await signUpByHand(page);

  const other = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  const otherPage = await other.newPage();
  await otherPage.goto("/sign-in");
  await otherPage.getByLabel("Email").fill(email);
  await otherPage.getByLabel("Password", { exact: true }).fill("correct horse");
  await otherPage.getByRole("button", { name: "Sign in" }).click();
  await expect(otherPage.getByRole("heading", { name: "Ready" })).toBeVisible();
  await otherPage.getByRole("link", { name: /Unsorted/ }).click();
  await expect(otherPage.getByRole("heading", { name: "Unsorted" })).toBeVisible();

  // This other device cannot save its thought yet, so the thought waits there.
  let attempts = 0;
  await otherPage.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") {
      await route.abort();
      attempts += 1;
      return;
    }
    return route.continue();
  });
  await otherPage.getByLabel("Catch a thought").fill("Waiting through the change");
  await otherPage.getByLabel("Catch a thought").press("Enter");
  await expect(otherPage.getByText("Waiting to send", { exact: true })).toBeVisible();
  await expect.poll(() => attempts).toBeGreaterThan(0);
  await expect(otherPage.getByText("Waiting to send", { exact: true })).toBeVisible();

  await openSettings(page);
  await use(page.getByRole("button", { name: "Change password" }));
  await expect(page.getByLabel("Current password")).toBeFocused();
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");
  await use(page.getByRole("button", { name: "Save password" }));

  await expect(page.getByRole("status")).toHaveText(changedMessage);
  await expect(page.getByLabel("Current password")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change password" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByRole("button", { name: "Change password" })).toBeFocused();
  await expectAccessible();

  // The other browser finds its session ended at its next request, and its thought waits for sign-in.
  await otherPage.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(otherPage.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(
    otherPage.getByText(
      "1 thought is waiting. Sign in to the same account to send it. Signing in to another account discards it.",
    ),
  ).toBeVisible();
  await otherPage.getByLabel("Email").fill(email);
  await otherPage.getByLabel("Password", { exact: true }).fill("a brand new password");
  await otherPage.getByRole("button", { name: "Sign in" }).click();
  await expect(otherPage.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(otherPage.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(otherPage.getByText("Waiting through the change")).toBeVisible();
  await expect(otherPage.getByText("Not saved", { exact: true })).toHaveCount(0);
  await otherPage.unroute("**/api/tasks");
  await otherPage.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(otherPage.getByText("Waiting to send", { exact: true })).toHaveCount(0);
  await expect(otherPage.getByText("Waiting through the change")).toBeVisible();
  await other.close();
});

test("AC-007.2 each problem is said beside its box and keeps what was typed", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  await use(page.getByRole("button", { name: "Change password" }));
  const current = page.getByLabel("Current password");
  const fresh = page.getByLabel("New password");

  await current.fill("wrong horse");
  await fresh.fill("a brand new password");
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByText(wrongCurrent)).toBeVisible();
  await expect(current).toHaveValue("wrong horse");
  await expect(fresh).toHaveValue("a brand new password");
  await expect(current).toHaveAttribute("aria-invalid", "true");
  await expectAccessible();

  let passwordRequests = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/password") {
      passwordRequests += 1;
    }
  });
  await current.fill("wrong horse");
  await fresh.fill("nine char");
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByText(lengthMessage)).toBeVisible();
  expect(passwordRequests).toBe(0);
  await expect(current).toHaveValue("wrong horse");
  await expect(fresh).toHaveValue("nine char");
  await expect(page.getByText(wrongCurrent)).toHaveCount(0);

  await current.fill("correct horse");
  await fresh.fill("a".repeat(129));
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByText(lengthMessage)).toBeVisible();
  expect(passwordRequests).toBe(0);
  await expect(current).toHaveValue("correct horse");
  await expect(fresh).toHaveValue("a".repeat(129));

  await page.route("**/api/password", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await current.fill("correct horse");
  await fresh.fill("a brand new password");
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByText("Something went wrong. Try again.")).toBeVisible();
  await expect(current).toHaveValue("correct horse");
  await expect(fresh).toHaveValue("a brand new password");
  await page.unroute("**/api/password");
});

test("AC-007.2 pressing twice before the answer sends it once", async ({ page, use }) => {
  await signUpByHand(page);
  await openSettings(page);
  await use(page.getByRole("button", { name: "Change password" }));
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");

  let sends = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/password") {
      sends += 1;
    }
  });
  await page.evaluate(() => {
    const form = document.querySelector<HTMLFormElement>("form#change-password-form");
    form?.requestSubmit();
    form?.requestSubmit();
  });

  await expect(page.getByRole("status")).toHaveText(changedMessage);
  expect(sends).toBe(1);
});

test("AC-007.2 no answer says the password may have changed, keeps what was typed, and sending again is a new try", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  await use(page.getByRole("button", { name: "Change password" }));
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");

  let attempts = 0;
  await page.route("**/api/password", async (route) => {
    attempts += 1;
    if (attempts === 1) return route.abort();
    return route.continue();
  });
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByText(unconfirmed)).toBeVisible();
  await expect(page.getByLabel("Current password")).toHaveValue("correct horse");
  await expect(page.getByLabel("New password")).toHaveValue("a brand new password");

  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.locator(".settings-change-password .settings-status")).toHaveText(
    changedMessage,
  );
  await expect(page.locator("#offline-line")).toHaveCount(0);
  expect(attempts).toBe(2);
  await page.unroute("**/api/password");
});

test("AC-007.2 after 10 wrong current passwords, changing pauses and says so", async ({
  page,
  baseURL,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  const session = (await page.evaluate(() =>
    fetch("/api/session").then((answer) => answer.json()),
  )) as { account: { id: string } };
  const address = baseURL ?? "https://127.0.0.1:4330";
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await page.request.post(`${address}/api/password`, {
      headers: { origin: address, "taskapp-account": session.account.id },
      data: { currentPassword: "wrong horse", newPassword: "a brand new password" },
    });
    expect(response.status()).toBe(attempt < 9 ? 422 : 429);
  }

  await use(page.getByRole("button", { name: "Change password" }));
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByText(pausedMessage)).toBeVisible();
  await expect(page.getByLabel("Current password")).toHaveValue("correct horse");
  await expect(page.getByLabel("New password")).toHaveValue("a brand new password");
  await expectAccessible();
});

test("AC-007.1 reopening clears the old message, and Change password cannot close while saving", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  const toggle = page.getByRole("button", { name: "Change password" });
  const gate: { release: () => void } = { release: () => undefined };
  const held = new Promise<void>((resolve) => {
    gate.release = () => resolve();
  });
  const started: { mark: () => void } = { mark: () => undefined };
  const whenHeld = new Promise<void>((resolve) => {
    started.mark = () => resolve();
  });
  let first = true;
  await page.route("**/api/password", async (route) => {
    if (first) {
      first = false;
      started.mark();
      await held;
    }
    return route.continue();
  });
  await use(toggle);
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await whenHeld;

  await expect(toggle).toBeDisabled();
  await expect(page.getByLabel("Current password")).toBeVisible();
  gate.release();
  await expect(page.getByRole("status")).toHaveText(changedMessage);
  await expect(toggle).toBeEnabled();

  await use(toggle);
  await expect(page.getByRole("status")).toHaveText("");
  await expect(page.getByLabel("Current password")).toBeVisible();
  await use(page.getByRole("button", { name: "Cancel" }));
  await page.unroute("**/api/password");
});

test("AC-007.5 if Settings loses to a reset link, it says the current password no longer works", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  await use(page.getByRole("button", { name: "Change password" }));
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");
  await page.route("**/api/password", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "signed_out" }),
    }),
  );
  await use(page.getByRole("button", { name: "Save password" }));
  await expect(page.getByText(wrongCurrent)).toBeVisible();
  await expect(page.getByLabel("Current password")).toHaveValue("correct horse");
  await expect(page.getByLabel("New password")).toHaveValue("a brand new password");
  await page.unroute("**/api/password");
});

test("AC-007.1 and AC-007.2 Change password opens with focus; Cancel and success return focus and empty the boxes", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  const toggle = page.getByRole("button", { name: "Change password" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/password") {
      saves += 1;
    }
  });

  await use(toggle);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("Current password")).toBeFocused();
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");
  await expectAccessible();

  await use(page.getByRole("button", { name: "Cancel" }));
  await expect(page.getByLabel("Current password")).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  expect(saves).toBe(0);

  await use(toggle);
  await expect(page.getByLabel("Current password")).toHaveValue("");
  await expect(page.getByLabel("New password")).toHaveValue("");
  await page.getByLabel("Current password").fill("correct horse");
  await page.getByLabel("New password").fill("a brand new password");
  await use(page.getByRole("button", { name: "Save password" }));

  await expect(page.getByRole("status")).toHaveText(changedMessage);
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await use(toggle);
  await expect(page.getByLabel("Current password")).toHaveValue("");
  await expect(page.getByLabel("New password")).toHaveValue("");
});
