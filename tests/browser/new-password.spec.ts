import { expect, test } from "./app-test.ts";
import { aFreshEmail, passwordLinkSecretFor, signUpByHand } from "./setup.ts";

const address = "https://127.0.0.1:4330";

async function createAccountElsewhere(
  browser: import("@playwright/test").Browser,
  baseURL: string | undefined,
  email = aFreshEmail(),
): Promise<string> {
  const setUp = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  await signUpByHand(await setUp.newPage(), email, "correct horse");
  await setUp.close();
  return email;
}

async function openResetLink(page: import("@playwright/test").Page, secret: string): Promise<void> {
  await page.goto(`/new-password#${secret}`);
}

test("AC-007.5 from signed out to Ready, and the secret is gone from the address and every request", async ({
  page,
  browser,
  baseURL,
  expectAccessible,
}) => {
  const base = baseURL ?? address;
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);

  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  await openResetLink(page, secret);

  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await expect(page.getByText(`For ${email}`)).toBeVisible();
  await expect(page.getByLabel("Catch a thought")).toHaveCount(0);
  expect(page.url()).toBe(`${base}/new-password`);
  await expectAccessible();

  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  expect(page.url()).toBe(`${base}/ready`);
  expect(urls.every((url) => !url.includes(secret))).toBe(true);
});

test("AC-007.5 a reload keeps the link working, and a second link in the same tab is checked and works", async ({
  page,
  browser,
  baseURL,
}) => {
  const base = baseURL ?? address;
  const emailA = await createAccountElsewhere(browser, baseURL);
  const emailB = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secretA = await passwordLinkSecretFor(page, emailA);
  const secretB = await passwordLinkSecretFor(page, emailB);

  await openResetLink(page, secretA);
  await expect(page.getByText(`For ${emailA}`)).toBeVisible();
  await page.reload();
  await expect(page.getByText(`For ${emailA}`)).toBeVisible();
  expect(page.url()).toBe(`${base}/new-password`);

  // A second link only changes the part after #, so there is no reload.
  await page.evaluate((secret) => {
    window.location.hash = `#${secret}`;
  }, secretB);
  await expect(page.getByText(`For ${emailB}`)).toBeVisible();
  expect(page.url()).toBe(`${base}/new-password`);

  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  const session = (await page.evaluate(() =>
    fetch("/api/session").then((answer) => answer.json()),
  )) as { account: { email: string } };
  expect(session.account.email).toBe(emailB);
});

test("AC-007.5 a second link opened while a save is on its way is not cleared by the first answer", async ({
  page,
  browser,
  baseURL,
}) => {
  const emailA = await createAccountElsewhere(browser, baseURL);
  const emailB = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secretA = await passwordLinkSecretFor(page, emailA);
  const secretB = await passwordLinkSecretFor(page, emailB);
  await openResetLink(page, secretA);
  await expect(page.getByText(`For ${emailA}`)).toBeVisible();
  await page.getByLabel("New password").fill("first link password");

  const gate: { release: () => void } = { release: () => undefined };
  const held = new Promise<void>((resolve) => {
    gate.release = () => resolve();
  });
  const started: { mark: () => void } = { mark: () => undefined };
  const whenHeld = new Promise<void>((resolve) => {
    started.mark = () => resolve();
  });
  await page.route("**/api/password-links/use", async (route) => {
    const body = route.request().postDataJSON() as { secret?: string };
    if (body.secret === secretA) {
      started.mark();
      await held;
    }
    return route.continue();
  });
  const responseA = page.waitForResponse((response) => {
    if (!response.url().endsWith("/api/password-links/use")) return false;
    const body = response.request().postDataJSON() as { secret?: string };
    return body.secret === secretA;
  });
  await page.getByRole("button", { name: "Save password" }).click();
  await whenHeld;

  await page.evaluate((secret) => {
    window.location.hash = `#${secret}`;
  }, secretB);
  await expect(page.getByText(`For ${emailB}`)).toBeVisible();

  gate.release();
  await responseA;
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

  await expect(page.getByText(`For ${emailB}`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ready" })).toHaveCount(0);
  await expect(page.getByLabel("New password")).toHaveValue("");

  await page.getByLabel("New password").fill("second link password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  const session = (await page.evaluate(() =>
    fetch("/api/session").then((answer) => answer.json()),
  )) as { account: { email: string } };
  expect(session.account.email).toBe(emailB);
  await page.unroute("**/api/password-links/use");
});

test("AC-007.5 the secret is gone after leaving the page", async ({ page, browser, baseURL }) => {
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);
  await openResetLink(page, secret);
  await expect(page.getByText(`For ${email}`)).toBeVisible();

  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.goto("/new-password");
  await expect(
    page.getByText("This link no longer works. Ask whoever runs this app for a new one."),
  ).toBeVisible();
});

test("AC-007.5 a late signed-out answer about the old session does not replace the new account", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);

  const gate: { release: () => void } = { release: () => undefined };
  const held = new Promise<void>((resolve) => {
    gate.release = () => resolve();
  });
  const late: { sent: () => void } = { sent: () => undefined };
  const lateSent = new Promise<void>((resolve) => {
    late.sent = () => resolve();
  });
  let wasHeld = false;
  await page.route("**/api/session", async (route) => {
    if (route.request().method() === "GET" && !wasHeld) {
      wasHeld = true;
      await held;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "taskapp-version": "test" },
        body: JSON.stringify({ account: null }),
      });
      late.sent();
      return;
    }
    return route.continue();
  });
  try {
    await openResetLink(page, secret);
    await expect(page.getByText(`For ${email}`)).toBeVisible();
    await page.getByLabel("New password").fill("a brand new password");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();

    gate.release();
    await lateSent;
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCount(0);
  } finally {
    gate.release();
    await page.unroute("**/api/session");
  }
});

test("AC-007.6 pressing Save twice sends one request", async ({ page, browser, baseURL }) => {
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);
  await openResetLink(page, secret);
  await expect(page.getByText(`For ${email}`)).toBeVisible();
  await page.getByLabel("New password").fill("a brand new password");

  let sends = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/password-links/use"
    ) {
      sends += 1;
    }
  });
  await page.evaluate(() => {
    const form = document.querySelector<HTMLFormElement>("form#new-password-form");
    form?.requestSubmit();
    form?.requestSubmit();
  });
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  expect(sends).toBe(1);
});

test("AC-007.5 a wrong length is said beside the box, keeps what was typed, and does not use the link up", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);
  await openResetLink(page, secret);
  await expect(page.getByText(`For ${email}`)).toBeVisible();

  let uses = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/password-links/use"
    ) {
      uses += 1;
    }
  });
  await page.getByLabel("New password").fill("nine char");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Use 10 to 128 characters")).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveValue("nine char");
  expect(uses).toBe(0);

  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  expect(uses).toBe(1);
});

test("AC-007.6 a dead link says it no longer works and offers sign-in", async ({
  page,
  browser,
  baseURL,
  request,
  expectAccessible,
}) => {
  const base = baseURL ?? address;
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);
  const used = await request.post(`${base}/api/password-links/use`, {
    headers: { origin: base },
    data: { secret, newPassword: "a brand new password" },
  });
  expect(used.status()).toBe(200);

  await openResetLink(page, secret);
  const message = page.getByText(
    "This link no longer works. Ask whoever runs this app for a new one.",
  );
  await expect(message).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveCount(0);
  await expectAccessible();

  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(page.url()).toBe(`${base}/sign-in`);
});

test("AC-007.5 opening a link while not connected says Not connected and offers Try again", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);

  await page.route("**/api/password-links/check", (route) => route.abort());
  await openResetLink(page, secret);
  await expect(page.getByText("Not connected")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.unroute("**/api/password-links/check");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(`For ${email}`)).toBeVisible();
});

test("AC-007.6 no answer after saving says the password may be set, offers Try again and Sign in, and keeps what was typed", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await createAccountElsewhere(browser, baseURL);
  await page.goto("/sign-in");
  const secret = await passwordLinkSecretFor(page, email);
  await openResetLink(page, secret);
  await expect(page.getByText(`For ${email}`)).toBeVisible();
  await page.getByLabel("New password").fill("a brand new password");

  const payloads: unknown[] = [];
  let attempts = 0;
  await page.route("**/api/password-links/use", async (route) => {
    attempts += 1;
    payloads.push(route.request().postDataJSON());
    if (attempts === 1) return route.abort();
    return route.continue();
  });
  await page.getByRole("button", { name: "Save password" }).click();

  await expect(
    page.getByText("Couldn't confirm it. Your new password may already be set."),
  ).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveValue("a brand new password");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  expect(attempts).toBe(2);
  expect(payloads[0]).toEqual({ secret, newPassword: "a brand new password" });
  expect(payloads[1]).toEqual(payloads[0]);
  await page.unroute("**/api/password-links/use");
});
