import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  catchByRequest,
  createProjectByRequest,
  fileByRequest,
  moveByRequest,
  moveProjectByRequest,
  placesOn,
  resetViewOn,
  setDates,
  signUpByHand,
  startResetByRequest,
  todayOn,
  waitForHeading,
} from "./setup.ts";

function daysAway(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test("AC-006.6 each answer in step 4, with a place asked when taking one back", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");

  for (const name of ["Handed one", "Handed two", "Handed three"]) {
    const id = await catchByRequest(page, name);
    await moveByRequest(page, id, "with_others", { withWhom: "Sam" });
    await setDates(page, id, { handedOverOn: daysAway(today, -8) });
  }
  const later = await catchByRequest(page, "A later task");
  await moveByRequest(page, later, "later");

  const view = await startResetByRequest(page);
  expect(view.reset?.at).toBe(4);
  await page.goto("/reset/step");
  await waitForHeading(page, "Chase what's with others");
  await expectAccessible();
  await expect(page.getByText("3 left")).toBeVisible();

  // Still waiting changes nothing, so it comes up again in the next reset.
  await use(page.locator("button").filter({ hasText: "Still waiting" }));
  await expect(page.getByText("2 left")).toBeVisible();
  await expect(page.getByText("Handed one is still with Sam.")).toBeVisible();
  await expect(page.locator("h3").filter({ hasText: "Handed two" })).toBeFocused();

  // Open and back, as AC-006.12 asks.
  await use(page.locator("a").filter({ hasText: "Open" }).first());
  await expect(page.locator("h1").filter({ hasText: "Handed one" })).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Close" }).first());
  await waitForHeading(page, "Chase what's with others");

  // Taking it back asks for a place.
  await use(page.locator("button").filter({ hasText: "Take it back" }));
  await expect(page.locator("h2").filter({ hasText: "Choose a place" })).toBeVisible();
  await use(page.getByLabel("Computer"));
  await expect(page.getByText("1 left")).toBeVisible();

  await use(page.locator("button").filter({ hasText: "Done" }).first());
  await waitForHeading(page, "Look through Later");
});

test("AC-006.7 step 5 shows 10 of 12, keeps the same 10 after a stop, and asks for a place", async ({
  page,
  use,
}, testInfo) => {
  await signUpByHand(page);
  const names = Array.from(
    { length: 12 },
    (_, index) => `Later ${String(index + 1).padStart(2, "0")}`,
  );
  for (const name of names) {
    const id = await catchByRequest(page, name);
    await moveByRequest(page, id, "later");
  }

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");
  await expect(page.getByText("10 left")).toBeVisible();

  const view = await resetViewOn(page);
  const ids = (view.reset?.items ?? []).map((item) => item.id);
  expect(ids).toHaveLength(10);
  await expect(page.getByText(names[11] as string)).toHaveCount(0);

  // Keeping one moves to the next, and a stop and carry on keeps the same list.
  await use(page.locator("button").filter({ hasText: /^Keep$/ }));
  await expect(page.getByText("9 left")).toBeVisible();
  await expect(page.getByText(/Later 01 is kept for later\./)).toBeVisible();
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");
  await expect(page.getByText("9 left")).toBeVisible();
  await expect(page.getByText(names[11] as string)).toHaveCount(0);

  // A Later task with no place asks for one when made ready.
  await use(page.locator("button").filter({ hasText: "Make ready" }));
  await expect(page.locator("h2").filter({ hasText: "Choose a place" })).toBeVisible();
  await use(page.getByLabel("Computer"));
  await expect(page.getByText("8 left")).toBeVisible();

  // Deleting a Later task takes it out of the step too.
  await use(page.locator("button").filter({ hasText: /^Delete$/ }));
  await expect(page.getByText("7 left")).toBeVisible();
  await expect(page.getByText(/Later 03 is in Trash\./)).toBeVisible();
  expect(testInfo.project.name).toBeTruthy();
});

test("AC-006.7 deleting a Later project asks about its tasks", async ({ page, use }) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "A later project");
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  await addStepByRequest(page, project.id, "A task inside it", place.id);
  await moveProjectByRequest(page, project.id, "active", "later");

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");
  await use(page.locator("button").filter({ hasText: /^Delete$/ }));
  await expect(page.getByText("Delete this project?")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Delete them too" }));
  await waitForHeading(page, "You're reset");
});

test("AC-006.13 an item answered on another screen says so", async ({ page, use }) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const filed = await fileByRequest(page, {
    original: "Answered elsewhere",
    placeId: place.id,
  });
  await moveByRequest(page, filed.id, "later");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");

  // The server's answer when another device has already moved it: nothing changes, and the screen
  // says so rather than pretending it saved.
  await page.route("**/api/tasks/*/move", (route) =>
    route.fulfill({
      status: 409,
      headers: { "taskapp-version": "test" },
      json: { code: "wrong_state" },
    }),
  );
  await use(page.locator("button").filter({ hasText: "Make ready" }));
  await expect(page.getByText("It was answered somewhere else.")).toBeVisible();
});

test("AC-006.13 a failed answer stays on the item and Try again saves it", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const task = await catchByRequest(page, "Fails once");
  await moveByRequest(page, task, "later");
  const also = await catchByRequest(page, "Stays after it");
  await moveByRequest(page, also, "later");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");

  let failed = false;
  await page.route("**/api/resets/*/answers", (route) => {
    if (!failed) {
      failed = true;
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        headers: { "taskapp-version": "test" },
        body: JSON.stringify({ code: "bad_request" }),
      });
    }
    return route.continue();
  });
  await use(page.locator("button").filter({ hasText: /^Keep$/ }));
  await expect(page.getByText("Not saved. Nothing has changed.")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Try again" }));
  await expect(page.getByText("1 left")).toBeVisible();
});

test("AC-006.13 a failed automatic clear says Not saved and Try again clears the step", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const later = await catchByRequest(page, "A later task");
  await moveByRequest(page, later, "later");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");

  let failed = false;
  await page.route(/\/api\/resets\/[^/]+\/steps\/\d+$/, (route) => {
    if (!failed) {
      failed = true;
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        headers: { "taskapp-version": "test" },
        body: JSON.stringify({ code: "bad_request" }),
      });
    }
    return route.continue();
  });
  await use(page.locator("button").filter({ hasText: /^Delete$/ }));
  await expect(page.getByText("Not saved. Nothing has changed.")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Try again" }));
  await waitForHeading(page, "You're reset");
});
