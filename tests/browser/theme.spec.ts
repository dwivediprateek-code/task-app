import type { Page } from "@playwright/test";
import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  openSettings,
  placesOn,
  signUpByHand,
  startResetByRequest,
} from "./setup.ts";

// AC-011.10: light or dark, chosen on each device. Until the switch is first used, the device decides.

const onDesktop = (name: string) => name.startsWith("desktop");
const night = "rgb(18, 20, 23)";
const day = "rgb(255, 255, 255)";

const theSwitch = (page: Page) => page.getByRole("button", { name: "Dark mode" });
const background = (page: Page) => expect.poll(() => bodyColour(page));
const bodyColour = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const barColours = (page: Page) =>
  page
    .locator('meta[name="theme-color"]')
    .evaluateAll((bars) => bars.map((bar) => bar.getAttribute("content")));

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
});

test("AC-011.10 the app follows the device until the switch is first used", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await background(page).toBe(day);
  await expect(theSwitch(page)).toHaveAttribute("aria-pressed", "false");

  await page.emulateMedia({ colorScheme: "dark" });
  await background(page).toBe(night);
  await expect(theSwitch(page)).toHaveAttribute("aria-pressed", "true");
  expect(await barColours(page)).toEqual(["#ffffff", "#121417"]);

  await use(theSwitch(page));
  await background(page).toBe(day);
  expect(await barColours(page)).toEqual(["#ffffff", "#ffffff"]);

  // From now on the device changing changes nothing here.
  await page.emulateMedia({ colorScheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(theSwitch(page)).toHaveAttribute("aria-pressed", "false");
  await background(page).toBe(day);
});

test("AC-011.10 one use switches every screen at once, with no reload", async ({ page, use }) => {
  await signUpByHand(page);
  await page.evaluate(() => {
    (window as unknown as { notReloaded: boolean }).notReloaded = true;
  });
  await use(theSwitch(page));
  await background(page).toBe(night);
  expect(await barColours(page)).toEqual(["#121417", "#121417"]);

  for (const [link, heading] of [
    ["Ready", "Ready"],
    ["Projects", "Projects"],
    ["More", "More"],
  ] as const) {
    await page.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    expect(await bodyColour(page)).toBe(night);
  }
  expect(
    await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded),
  ).toBe(true);
});

test("AC-011.10 Space and Enter both switch it", async ({ page }, testInfo) => {
  if (!onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  await theSwitch(page).focus();
  await page.keyboard.press("Space");
  await background(page).toBe(night);
  await page.keyboard.press("Enter");
  await background(page).toBe(day);
});

test("AC-011.10 the choice stays after a reload, signing out and signing in", async ({
  page,
  use,
}) => {
  const email = await signUpByHand(page);
  await use(theSwitch(page));
  await page.reload();
  await background(page).toBe(night);
  await expect(theSwitch(page)).toHaveAttribute("aria-pressed", "true");

  await openSettings(page);
  await use(page.getByRole("button", { name: "Sign out" }));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  // Sign in has no switch, and uses the mode saved on this device. Signing out left the key alone.
  await expect(theSwitch(page)).toHaveCount(0);
  await background(page).toBe(night);
  expect(await page.evaluate(() => localStorage.getItem("taskapp-theme"))).toBe("dark");

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await use(page.getByRole("button", { name: "Sign in" }));
  await expect(theSwitch(page)).toHaveAttribute("aria-pressed", "true");
  await background(page).toBe(night);
});

for (const path of ["/sign-in", "/sign-up", "/new-password"]) {
  test(`AC-011.10 ${path} has no switch and uses the device's mode when none is saved`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await background(page).toBe(night);
    await expect(theSwitch(page)).toHaveCount(0);
  });
}

for (const [saved, device] of [
  ["dark", "light"],
  ["light", "dark"],
] as const) {
  test(`AC-011.10 a saved ${saved} shows no flash of ${device} while the page loads`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: device });
    await page.addInitScript((mode) => {
      localStorage.setItem("taskapp-theme", mode);
      document.addEventListener(
        "DOMContentLoaded",
        () => {
          (window as unknown as { firstMode: string | null }).firstMode =
            document.documentElement.getAttribute("data-theme");
        },
        { once: true },
      );
    }, saved);
    // Without the app's own script, what is on the page is what the first paint has.
    await page.route("**/assets/*.js", (route) => route.abort());
    await page.goto("/sign-in");
    expect(await page.evaluate(() => (window as unknown as { firstMode: string }).firstMode)).toBe(
      saved,
    );
    await background(page).toBe(saved === "dark" ? night : day);
  });
}

test("AC-011.10 the switch still works when the browser won't store the choice", async ({
  page,
  use,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("refused", "SecurityError");
      },
    });
  });
  await signUpByHand(page);
  await use(theSwitch(page));
  await background(page).toBe(night);
  // Nothing else breaks: other screens open, still dark.
  await openSettings(page);
  expect(await bodyColour(page)).toBe(night);
});

test("AC-011.10 the switch is beside the catch box on a phone, and at the foot of the menu on a desktop", async ({
  page,
  expectAccessible,
}, testInfo) => {
  await signUpByHand(page);
  const box = await theSwitch(page).boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
  const input = await page.getByLabel("Catch a thought").boundingBox();
  if (onDesktop(testInfo.project.name)) {
    const menu = await page.getByRole("navigation", { name: "Main" }).boundingBox();
    const more = await page.getByRole("link", { name: "More" }).boundingBox();
    expect(box?.x).toBeLessThan((menu?.x ?? 0) + (menu?.width ?? 0));
    expect(box?.y).toBeGreaterThan((more?.y ?? 0) + (more?.height ?? 0));
    expect(
      (menu?.y ?? 0) + (menu?.height ?? 0) - ((box?.y ?? 0) + (box?.height ?? 0)),
    ).toBeLessThan(48);
  } else {
    expect(box?.x).toBeGreaterThanOrEqual((input?.x ?? 0) + (input?.width ?? 0));
    expect(Math.abs((box?.y ?? 0) - (input?.y ?? 0))).toBeLessThan(8);
  }
  await expectAccessible();
});

test("AC-011.10 sorting and a weekly reset step on a phone keep the mode and show no switch", async ({
  page,
  use,
}, testInfo) => {
  if (onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  await use(theSwitch(page));
  await catchByRequest(page, "Something to sort");
  await placesOn(page);
  await page.goto("/sort");
  await expect(page.getByText("Something to sort").first()).toBeVisible();
  await background(page).toBe(night);
  await expect(theSwitch(page)).toBeHidden();

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
  await background(page).toBe(night);
  await expect(theSwitch(page)).toBeHidden();
});

test("AC-011.10 with reduce motion on, the knob moves without sliding", async ({ page }) => {
  await signUpByHand(page);
  const knob = page.locator(".theme-switch-knob");
  expect(await knob.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0.25s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await knob.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
});
