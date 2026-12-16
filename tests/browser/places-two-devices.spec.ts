import { expect, test } from "./app-test.ts";
import { catchByRequest, fileByRequest, openSettings, placesOn, signUpByHand } from "./setup.ts";

async function signInSecondBrowser(
  browser: import("@playwright/test").Browser,
  baseURL: string | undefined,
  email: string,
) {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  const other = await context.newPage();
  await other.goto("/sign-in");
  await other.getByLabel("Email").fill(email);
  await other.getByLabel("Password", { exact: true }).fill("correct horse");
  await other.getByRole("button", { name: "Sign in" }).click();
  await expect(other.getByRole("heading", { name: "Ready" })).toBeVisible();
  return { context, other };
}

test("AC-009.8 places changed on another device appear within 60 seconds", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.clock.install();
  const email = await signUpByHand(page);
  await openSettings(page);
  await expect(page.locator(".place-row").first()).toContainText("Computer");

  const { context, other } = await signInSecondBrowser(browser, baseURL, email);
  try {
    await other.goto("/settings");
    await other.getByRole("button", { name: "Edit Computer" }).click();
    await other.getByLabel("Name").fill("Workstation");
    await other.getByRole("button", { name: "Save" }).click();
    await expect(other.locator(".place-row").first()).toContainText("Workstation");
  } finally {
    await context.close();
  }

  await page.clock.runFor(60_000);
  await expect(page.locator(".place-row").first()).toContainText("Workstation");
});

test("AC-009.8 sort card and task page handle a place deleted on another device, keeping everything else", async ({
  page,
  browser,
  baseURL,
  use,
}) => {
  const email = await signUpByHand(page);
  const initialPlaces = await placesOn(page);
  const computer = initialPlaces[0];
  const calls = initialPlaces[1];
  const errands = initialPlaces[2];
  if (!computer || !calls || !errands) throw new Error("missing default places");

  await catchByRequest(page, "Sort me carefully");
  const existingTask = await fileByRequest(page, {
    original: "Keep my edits",
    placeId: computer.id,
  });

  const { context, other } = await signInSecondBrowser(browser, baseURL, email);
  try {
    // 1. Open sort card on Device A, edit words, choose Calls, then Device B deletes Calls.
    await page.goto("/unsorted");
    await use(page.getByRole("link", { name: "Start sorting" }));
    await page.getByLabel("First step").fill("Edited before filing");
    await page.getByRole("radio", { name: "Calls" }).check({ force: true });

    await other.goto("/settings");
    await other.getByRole("button", { name: "Edit Calls" }).click();
    await other.getByRole("button", { name: "Delete" }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(other.getByText("Calls deleted.")).toBeVisible();

    await use(page.getByRole("button", { name: "File it" }));
    await expect(page.getByText("That place is no longer there. Choose another.")).toBeVisible();
    await expect(page.getByLabel("First step")).toHaveValue("Edited before filing");

    // 2. Open Task page on Device A, edit words and choose Errands, then Device B deletes Errands.
    await page.goto(`/tasks/${existingTask.id}`);
    await page.getByLabel("First step").fill("Still my edited words");
    await page.getByRole("radio", { name: "Errands" }).check({ force: true });

    await other.getByRole("button", { name: "Edit Errands" }).click();
    await other.getByRole("button", { name: "Delete" }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(other.getByText("Errands deleted.")).toBeVisible();

    await use(page.getByRole("button", { name: "Save" }));
    await expect(page.getByText("That place is no longer there. Choose another.")).toBeVisible();
    await expect(page.getByLabel("First step")).toHaveValue("Still my edited words");
  } finally {
    await context.close();
  }
});

test("AC-009.8 Settings handles concurrent name conflict and deleted place, and Ready opens its first place when open one is gone", async ({
  page,
  browser,
  baseURL,
  use,
  hasTouch,
}) => {
  const email = await signUpByHand(page);
  const initialPlaces = await placesOn(page);
  const computer = initialPlaces[0];
  const calls = initialPlaces[1];
  if (!computer || !calls) throw new Error("missing default places");

  await fileByRequest(page, { original: "Computer task", placeId: computer.id });
  await fileByRequest(page, { original: "Calls task", placeId: calls.id });

  // Open Ready on Device A and select Calls (so phone remembers Calls as the open place).
  await page.goto("/ready");
  if (hasTouch) {
    const callsBand = page.locator(".ready-band-button", { hasText: "Calls" });
    await expect(callsBand).toBeVisible();
    await use(callsBand);
    await expect(callsBand).toHaveAttribute("aria-expanded", "true");
  }

  // Open Settings on Device A and open Computer for editing before Device B acts.
  await openSettings(page);
  await use(page.getByRole("button", { name: "Edit Computer" }));

  const { context, other } = await signInSecondBrowser(browser, baseURL, email);
  try {
    // Device B adds "Studio" and deletes "Calls".
    await other.goto("/settings");
    await other.getByRole("button", { name: "Add a place" }).click();
    await other.getByLabel("Name").fill("Studio");
    await other.getByRole("button", { name: "Save" }).click();
    await expect(other.locator(".place-row").last()).toContainText("Studio");

    // Device A tries to rename Computer to "Studio" (taken in the meantime) -> refused beside box, keeps text.
    await page.getByLabel("Name").fill("Studio");
    await use(page.getByRole("button", { name: "Save" }));
    await expect(page.getByText("You already have a place called Studio.")).toBeVisible();
    await expect(page.getByLabel("Name")).toHaveValue("Studio");
    await use(page.getByRole("button", { name: "Cancel" }));

    // Device A opens Calls, then Device B deletes Calls -> Device A tries to rename -> says it's gone.
    await use(page.getByRole("button", { name: "Edit Calls" }));
    await other.getByRole("button", { name: "Edit Calls" }).click();
    await other.getByRole("button", { name: "Delete" }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(other.getByText("Calls deleted.")).toBeVisible();

    await page.getByLabel("Name").fill("Phone");
    await use(page.getByRole("button", { name: "Save" }));
    await expect(page.getByText("That place has been deleted on another device.")).toBeVisible();
  } finally {
    await context.close();
  }

  // Device A returns to Ready: Calls (last open) is gone, so Ready opens its first place (Computer).
  await page.goto("/ready");
  if (hasTouch) {
    const firstBand = page.locator(".ready-band-button").first();
    await expect(firstBand).toContainText("Computer");
    await expect(firstBand).toHaveAttribute("aria-expanded", "true");
  } else {
    await expect(page.locator(".ready-place-heading").first()).toContainText("Computer");
  }
});
