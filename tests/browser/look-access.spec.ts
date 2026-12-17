import type { Page } from "@playwright/test";
import { expect, test } from "./app-test.ts";
import {
  aResetAt,
  catchByRequest,
  createProjectByRequest,
  fileByRequest,
  moveByRequest,
  passwordLinkSecretFor,
  placesOn,
  setDates,
  signUpByHand,
  todayOn,
} from "./setup.ts";

// AC-011.9 and AC-011.11: the accessibility check on every screen, in light and in dark. Each
// project runs it, so that is a phone and a desktop. expectAccessible also measures every control
// against 44 by 44 and checks that the page doesn't scroll sideways.

async function open(page: Page, path: string, settled: () => Promise<void>): Promise<void> {
  await page.goto(path);
  await settled();
  await expect(page.getByText(/Loading/)).toHaveCount(0);
}

const heading = (page: Page, name: string) => () =>
  expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
const words = (page: Page, text: string) => () =>
  expect(page.getByText(text, { exact: true }).filter({ visible: true }).first()).toBeVisible();

for (const mode of ["light", "dark"] as const) {
  test.describe(`in ${mode}`, () => {
    test.beforeEach(async ({ page }) => {
      // Reduced motion, so nothing is measured halfway through a transition.
      await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
    });

    test(`AC-011.9 sign in, sign up and choosing a new password, in ${mode}`, async ({
      page,
      expectAccessible,
    }) => {
      // Before there is any account, so nothing is remembered that could show sign in instead.
      await open(page, "/sign-in", heading(page, "Sign in"));
      await expectAccessible();
      await open(page, "/sign-up", heading(page, "Create an account"));
      await expectAccessible();

      const secret = await passwordLinkSecretFor(page, await signUpByHand(page));
      await open(page, `/new-password#${secret}`, heading(page, "Choose a new password"));
      await expectAccessible();
    });

    test(`AC-011.9 Ready and every list, in ${mode}`, async ({ page, use, expectAccessible }) => {
      test.slow();
      await signUpByHand(page);
      await open(page, "/ready", words(page, "Nothing is ready"));
      await expectAccessible();

      const places = await placesOn(page);
      for (const [i, place] of places.entries()) {
        const task = await fileByRequest(page, { original: `Ready task ${i}`, placeId: place.id });
        if (i === 0) await setDates(page, task.id, { dueOn: await todayOn(page) });
      }
      await catchByRequest(page, "A loose end", "With a note to read");
      const handed = await catchByRequest(page, "Ask Sam for the keys");
      await moveByRequest(page, handed, "with_others", { withWhom: "Sam" });
      const later = await catchByRequest(page, "Learn the guitar");
      await moveByRequest(page, later, "later");
      const coming = await catchByRequest(page, "Renew the passport");
      await moveByRequest(page, coming, "later");
      await setDates(page, coming, { bringBackOn: "2099-01-01" });
      const done = await catchByRequest(page, "Paid the bill");
      await moveByRequest(page, done, "done");
      const trashed = await catchByRequest(page, "An old idea");
      await moveByRequest(page, trashed, "trashed");

      await open(page, "/ready", words(page, "Ready task 0"));
      await expectAccessible();
      // A ticked box, its struck words and Undo.
      await use(page.getByRole("checkbox", { name: "Tick Ready task 0" }));
      await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
      await expectAccessible();

      await open(page, "/unsorted", words(page, "A loose end"));
      await expectAccessible();
      await open(page, "/with-others", words(page, "Ask Sam for the keys"));
      await expectAccessible();
      await open(page, "/later", words(page, "Learn the guitar"));
      await expectAccessible();
      await open(page, "/coming-back", words(page, "Renew the passport"));
      await expectAccessible();
      await open(page, "/done", words(page, "Paid the bill"));
      await expectAccessible();
      await open(page, "/trash", words(page, "An old idea"));
      await expectAccessible();
    });

    test(`AC-011.9 Projects, a project, a task, More and Settings, in ${mode}`, async ({
      page,
      expectAccessible,
    }) => {
      test.slow();
      await signUpByHand(page);
      const [place] = await placesOn(page);
      if (!place) throw new Error("the default places are missing");
      const task = await fileByRequest(page, { original: "Measure the wall", placeId: place.id });
      const project = await createProjectByRequest(page, "Study refit");

      await open(page, "/projects", words(page, "Study refit"));
      await expectAccessible();
      await open(page, `/projects/${project.id}`, heading(page, "Study refit"));
      await expectAccessible();
      await open(page, `/tasks/${task.id}`, () =>
        expect(page.getByLabel(/First step|Words|Task/).first()).toBeVisible(),
      );
      await expectAccessible();
      await open(page, "/more", heading(page, "More"));
      await expectAccessible();
      await open(page, "/settings", () =>
        expect(page.getByRole("button", { name: "Edit Anywhere" })).toBeVisible(),
      );
      await expectAccessible();
    });

    test(`AC-011.9 sorting, with a place chosen, in ${mode}`, async ({
      page,
      expectAccessible,
    }) => {
      await signUpByHand(page);
      await catchByRequest(page, "Sort out travel insurance");
      await open(page, "/sort", words(page, "Sort out travel insurance"));
      await expectAccessible();
      await page.getByRole("radio", { name: "Errands" }).check({ force: true });
      await expect(page.locator(".place-tick")).toBeVisible();
      await expectAccessible();
    });

    test(`AC-011.9 the weekly reset and a step of it, in ${mode}`, async ({
      page,
      expectAccessible,
    }) => {
      await signUpByHand(page);
      await open(page, "/reset", heading(page, "Weekly reset"));
      await expectAccessible();
      await aResetAt(page, 3);
      await open(page, "/reset/step", words(page, "A stuck project"));
      await expectAccessible();
    });
  });
}
