import type { Page, Route } from "@playwright/test";
import { addDays } from "../../src/shared/day.ts";
import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  aResetAt,
  catchByRequest,
  createProjectByRequest,
  editTaskByRequest,
  getProjectByRequest,
  listByRequest,
  moveByRequest,
  moveProjectByRequest,
  placesOn,
  resetViewOn,
  setDates,
  setResetState,
  signUpByHand,
  startResetByRequest,
  todayOn,
  waitForHeading,
} from "./setup.ts";

/** AC-006.13: what the reset does when a save fails, or another device gets there first. */

/**
 * The server refuses the change. A lost connection or a server error would turn the whole app
 * offline instead (AC-010.6), and the weekly reset then says it needs a connection.
 */
function refuse(route: Route): Promise<void> {
  return route.fulfill({
    status: 400,
    headers: { "taskapp-version": "test" },
    json: { code: "bad_request" },
  });
}

/** Refuses the first matching change, and lets the rest through. */
async function failOnce(
  page: Page,
  url: string | RegExp,
  answer: (route: Route) => Promise<void> = refuse,
): Promise<void> {
  let failed = false;
  await page.route(url, (route) => {
    if (failed || route.request().method() !== "POST") return route.continue();
    failed = true;
    return answer(route);
  });
}

/** The server saves the change, but the answer never arrives. */
async function loseTheAnswer(route: Route): Promise<void> {
  await route.fetch();
  await route.abort();
}

/** Reads the lists again now, as returning to the screen does, rather than after a minute. */
async function comeBackTo(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
}

async function laterTask(page: Page, words: string): Promise<string> {
  const id = await catchByRequest(page, words);
  await moveByRequest(page, id, "later");
  return id;
}

async function aLaterProject(page: Page, name: string): Promise<string> {
  const project = await createProjectByRequest(page, name);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  await addStepByRequest(page, project.id, "A task inside it", place.id);
  await moveProjectByRequest(page, project.id, "active", "later");
  return project.id;
}

async function aDueTaskWithSam(page: Page, words: string): Promise<void> {
  const id = await catchByRequest(page, words);
  await moveByRequest(page, id, "with_others", { withWhom: "Sam" });
  await setDates(page, id, { handedOverOn: addDays(await todayOn(page), -8) });
}

async function openStepFive(page: Page): Promise<void> {
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");
}

test("AC-006.13 Try again after a failed Make ready makes the project ready, and deletes nothing", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const id = await aLaterProject(page, "Move house");
  const stays = await laterTask(page, "Stays after it");
  await openStepFive(page);
  // The task was caught last, so the project is in front.
  await expect(page.locator("h3").filter({ hasText: "Move house" })).toBeVisible();

  await failOnce(page, "**/api/projects/*/move");
  await use(page.getByRole("button", { name: "Make ready, Move house" }));
  await expect(page.getByText("Not saved. Nothing has changed.")).toBeVisible();
  await use(page.getByRole("button", { name: "Try again" }));

  await expect(page.getByText("Move house is active.")).toBeVisible();
  expect((await getProjectByRequest(page, id)).state).toBe("active");
  expect((await listByRequest(page, "later")).map((task) => task.id)).toContain(stays);
});

test("AC-006.13 a failed delete can't reach the next item when another device answers first", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const first = await laterTask(page, "Failed to delete");
  const second = await laterTask(page, "Must stay");
  await openStepFive(page);

  await failOnce(page, "**/api/tasks/*/move", refuse);
  await use(page.getByRole("button", { name: "Delete, Failed to delete" }));
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await moveByRequest(page, first, "done");
  await comeBackTo(page);
  await expect(page.locator("h3").filter({ hasText: "Must stay" })).toBeVisible();
  await expect(page.getByText("It was answered somewhere else.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  expect((await listByRequest(page, "later")).map((task) => task.id)).toEqual([second]);
});

test("AC-006.13 a question left open closes when another device answers its item", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const first = await laterTask(page, "Asked about");
  const second = await laterTask(page, "Must stay");
  await openStepFive(page);

  await use(page.getByRole("button", { name: "Make ready, Asked about" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await moveByRequest(page, first, "done");
  await comeBackTo(page);

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("h3").filter({ hasText: "Must stay" })).toBeVisible();
  expect((await listByRequest(page, "later")).map((task) => task.id)).toEqual([second]);
});

test("AC-006.13 a failed answer about a project's tasks says so in the question, and Cancel drops it", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const id = await aLaterProject(page, "Garden fence");
  await openStepFive(page);

  await use(page.getByRole("button", { name: "Delete, Garden fence" }));
  const question = page.getByRole("dialog");
  await expect(question).toBeVisible();
  await failOnce(page, "**/api/projects/*/move");
  await use(question.getByRole("button", { name: "Delete them too" }));
  await expect(question.getByText("Not saved. Nothing has changed.")).toBeVisible();

  await use(question.getByRole("button", { name: "Cancel" }));
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  expect((await getProjectByRequest(page, id)).state).toBe("later");

  await use(page.getByRole("button", { name: "Delete, Garden fence" }));
  await use(question.getByRole("button", { name: "Delete them too" }));
  await waitForHeading(page, "You're reset");
});

test("AC-006.13 a project that becomes stuck elsewhere can't take the answer meant for another", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const asked = await createProjectByRequest(page, "Mmm asked about");
  const later = await laterTask(page, "Later task");
  await editTaskByRequest(page, later, { projectId: asked.id });
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");
  await use(page.getByRole("button", { name: "Finish it, Mmm asked about" }));
  const question = page.getByRole("dialog");
  await expect(question).toBeVisible();

  // One of these sorts before it, whichever way the list is ordered.
  const before = await createProjectByRequest(page, "Aaa new");
  const after = await createProjectByRequest(page, "Zzz new");
  const read = page.waitForResponse((response) => response.url().endsWith("/api/resets"));
  await comeBackTo(page);
  await (await read).finished();
  // Long enough for the screen to draw the new list behind the question.
  await page.waitForTimeout(500);
  await use(question.getByRole("button", { name: "Mark them all done" }));
  await expect(page.getByText("Mmm asked about is finished.")).toBeVisible();
  expect((await getProjectByRequest(page, asked.id)).state).toBe("finished");
  expect((await getProjectByRequest(page, before.id)).state).toBe("active");
  expect((await getProjectByRequest(page, after.id)).state).toBe("active");
});

test("AC-006.7 a place that has gone is asked for again", async ({ page, use }) => {
  await signUpByHand(page);
  await laterTask(page, "Needs a place");
  await openStepFive(page);
  await failOnce(page, "**/api/tasks/*/move", (route) =>
    route.fulfill({
      status: 404,
      headers: { "taskapp-version": "test" },
      json: { code: "place_not_found" },
    }),
  );

  await use(page.getByRole("button", { name: "Make ready, Needs a place" }));
  await use(page.getByRole("dialog").getByLabel("Computer"));
  await expect(page.getByText("That place is no longer there. Choose another.")).toBeVisible();
  await use(page.getByRole("dialog").getByLabel("Computer"));
  await waitForHeading(page, "You're reset");
});

test("AC-006.13 a Start that isn't saved says so and can be tried again", async ({ page, use }) => {
  await signUpByHand(page);
  await catchByRequest(page, "A loose end");
  await page.goto("/reset");
  await failOnce(page, "**/api/resets");

  await use(page.getByRole("button", { name: "Start" }));
  await expect(page.getByText("Not started. Nothing has changed.")).toBeVisible();
  await use(page.getByRole("button", { name: "Try again" }));
  await waitForHeading(page, "Sort every loose end");
});

test("AC-006.13 a Not this week that isn't saved says so and can be tried again", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await setResetState(page, { signUpOn: addDays(await todayOn(page), -8) });
  await page.goto("/ready");
  await failOnce(page, "**/api/resets/dismiss");

  await use(page.getByRole("button", { name: "Not this week" }));
  await expect(page.getByText("Not saved. The line is still here.")).toBeVisible();
  await expectAccessible();
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("Time for your weekly reset")).toHaveCount(0);
});

test("AC-006.2 step 1 can be skipped with a card open, and a failed skip says so", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "A stuck project");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByLabel("First step")).toBeVisible();
  await expect(page.getByText("It won't count unless you come back to it.")).toBeVisible();
  await expectAccessible();

  await failOnce(page, "**/api/resets/*/steps/1");
  await use(page.getByRole("button", { name: "Skip this step" }));
  await expect(page.getByText("Not saved. Your place is still here.")).toBeVisible();
  await expect(page.getByLabel("First step")).toBeVisible();
  await use(page.getByRole("button", { name: "Try again" }));
  await waitForHeading(page, "Give every project a next step");
  expect((await resetViewOn(page)).reset?.results[0]).toBe("skipped");
});

test("AC-006.3 skipping the step with a changed card asks first, and doing it later starts fresh", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await page.getByLabel("First step").fill("Changed on purpose");

  await use(page.getByRole("button", { name: "Skip this step" }));
  await use(page.getByRole("button", { name: "Keep editing" }));
  await expect(page.getByLabel("First step")).toHaveValue("Changed on purpose");

  await use(page.getByRole("button", { name: "Skip this step" }));
  await use(page.getByRole("button", { name: "Discard" }));
  await waitForHeading(page, "The steps you skipped");

  await use(page.getByRole("button", { name: "Do them now" }));
  await waitForHeading(page, "Sort every loose end");
  await expect(page.getByLabel("First step")).toHaveValue("A loose end");
});

test("AC-006.3 leaving a changed card for the list drops the change", async ({
  page,
  use,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await page.getByLabel("First step").fill("Changed on purpose");
  await use(page.getByRole("link", { name: "Back" }));
  await use(page.getByRole("button", { name: "Discard" }));
  await use(page.getByRole("button", { name: "Carry on" }));
  await expect(page.getByLabel("First step")).toHaveValue("A loose end");
});

test("AC-006.13 step 1 says when it couldn't clear itself, and Try again clears it", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "A stuck project");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");

  let sent = 0;
  await page.route("**/api/resets/*/steps/1", (route) => {
    sent += 1;
    return sent === 1 ? route.abort() : route.continue();
  });
  await use(page.getByRole("radio", { name: "Computer" }));
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("Not saved. Your place is still here.")).toBeVisible();
  // It waits to be asked, and never sends again by itself.
  await page.waitForTimeout(500);
  expect(sent).toBe(1);
  await use(page.getByRole("button", { name: "Try again" }));
  await waitForHeading(page, "Give every project a next step");
});

test("AC-006.12 the line about the last card says what really happened to it", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "A stuck project");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Delete" }));
  await waitForHeading(page, "Give every project a next step");
  await expect(page.getByText("A loose end is in Trash.")).toBeVisible();
});

test("AC-006.13 a step moved on by another device says so", async ({ page, use }) => {
  await signUpByHand(page);
  await laterTask(page, "A later task");
  await createProjectByRequest(page, "A stuck project");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");

  const other = await page.context().newPage();
  await other.goto("/reset/step");
  await waitForHeading(other, "Give every project a next step");

  await use(page.getByRole("button", { name: "Skip this step" }));
  await waitForHeading(page, "Look through Later");
  await expect(page.getByText("This reset moved on somewhere else.")).toHaveCount(0);

  await other.bringToFront();
  await comeBackTo(other);
  await waitForHeading(other, "Look through Later");
  await expect(other.getByText("This reset moved on somewhere else.")).toBeVisible();
  await other.close();
});

test("AC-006.8 a failed Do them now offers Try again", async ({ page, use }) => {
  await signUpByHand(page);
  await aResetAt(page, 5);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");
  await use(page.getByRole("button", { name: "Skip this step" }));
  await waitForHeading(page, "The steps you skipped");

  await failOnce(page, "**/api/resets/*/redo");
  await use(page.getByRole("button", { name: "Do them now" }));
  await expect(page.getByText("Not saved. Nothing has changed.")).toBeVisible();
  await use(page.getByRole("button", { name: "Try again" }));
  await waitForHeading(page, "Look through Later");
});

test("AC-006.8 after finishing and leaving, the reset offers Start another", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await page.goto("/reset");
  await use(page.getByRole("button", { name: "Start" }));
  await waitForHeading(page, "You're reset");
  await use(page.getByRole("link", { name: "See what's ready" }));
  await use(page.getByRole("link", { name: "More" }));
  await use(page.getByRole("link", { name: "Weekly reset" }));
  await expect(page.getByText("This week's reset is done.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start another" })).toBeVisible();
});

test("AC-006.11 the question about a project takes focus, and a failed answer can be tried again", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "A later project");
  await moveProjectByRequest(page, project.id, "active", "later");
  await openStepFive(page);
  await use(page.getByRole("button", { name: "Make ready, A later project" }));
  await expect(
    page.locator("h3").filter({ hasText: "What's next for A later project?" }),
  ).toBeFocused();

  await failOnce(page, "**/api/projects/*/move");
  await use(page.getByRole("button", { name: "Project finished" }));
  await expect(page.getByText("Not saved. Nothing changed.")).toBeVisible();
  await use(page.getByRole("button", { name: "Try again" }));
  await waitForHeading(page, "You're reset");
});

test("AC-006.5 Try again after a failed Move to Later moves the project, and adds no step", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "A stuck project");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");
  await page.getByLabel("Step", { exact: true }).fill("Typed before changing my mind");
  await page.getByLabel("Computer").check();

  await failOnce(page, "**/api/projects/*/move");
  await use(page.getByRole("button", { name: "Move to Later, A stuck project" }));
  await expect(page.getByText("Not saved. Nothing changed.")).toBeVisible();
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("A stuck project is in Later.")).toBeVisible();
  const after = await getProjectByRequest(page, project.id);
  expect(after.state).toBe("later");
  expect(after.tasks).toEqual([]);
});

test("AC-006.2 a failed skip is forgotten when the step changes, so it can't skip the next one", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "A stuck project");
  await aResetAt(page, 2);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look at last week and next week");
  await failOnce(page, "**/api/resets/*/steps/2");
  await use(page.getByRole("button", { name: "Skip this step" }));
  await expect(page.getByText("Not saved. Your place is still here.")).toBeVisible();
  await use(page.getByRole("button", { name: "Looks right" }));
  await waitForHeading(page, "Give every project a next step");
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("AC-006.3 sorting the last card after a failed skip clears the step instead", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "A stuck project");
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await failOnce(page, "**/api/resets/*/steps/1");
  await use(page.getByRole("button", { name: "Skip this step" }));
  await expect(page.getByText("Not saved. Your place is still here.")).toBeVisible();

  await use(page.getByRole("radio", { name: "Computer" }));
  await use(page.getByRole("button", { name: "File it" }));
  await waitForHeading(page, "Give every project a next step");
  expect((await resetViewOn(page)).reset?.results[0]).toBe("clear");
});

test("AC-006.13 and AC-010.6 an answer saved but never heard says the reset needs a connection, then the step goes on", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const id = await aLaterProject(page, "Garden fence");
  await openStepFive(page);
  await use(page.getByRole("button", { name: "Delete, Garden fence" }));
  const question = page.getByRole("dialog");
  await expect(question).toBeVisible();
  await failOnce(page, "**/api/projects/*/move", loseTheAnswer);
  await use(question.getByRole("button", { name: "Delete them too" }));
  // A lost answer is a lost connection, so the whole reset waits for one (AC-010.6).
  await expect(page.getByText("The weekly reset needs a connection.")).toBeVisible();
  expect((await getProjectByRequest(page, id)).state).toBe("trashed");

  await comeBackTo(page);
  await waitForHeading(page, "You're reset");
  await expect(question).toHaveCount(0);
});

test("AC-006.13 an answer given after another device left the step says the reset moved on", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await aDueTaskWithSam(page, "First with Sam");
  await aDueTaskWithSam(page, "Second with Sam");
  await laterTask(page, "A later task");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Chase what's with others");
  const other = await page.context().newPage();
  await other.goto("/reset/step");
  await waitForHeading(other, "Chase what's with others");

  await use(page.getByRole("button", { name: "Skip this step" }));
  await waitForHeading(page, "Look through Later");
  await other.bringToFront();
  await other.getByRole("button", { name: "Still waiting, First with Sam" }).click();
  await waitForHeading(other, "Look through Later");
  await expect(other.getByText("This reset moved on somewhere else.")).toBeVisible();
  await other.close();
});

test("AC-006.13 step 1 stops asking when its list can't be read again", async ({ page, use }) => {
  await signUpByHand(page);
  await aResetAt(page, 1);
  await page.goto("/reset/step");
  await waitForHeading(page, "Sort every loose end");
  await catchByRequest(page, "Caught elsewhere");
  await page.route("**/api/tasks?state=unsorted", refuse);
  let sent = 0;
  await page.route("**/api/resets/*/steps/1", (route) => {
    sent += 1;
    return route.continue();
  });

  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Already done" }));
  await expect(page.getByText("Not saved. Your place is still here.")).toBeVisible();
  await page.waitForTimeout(1000);
  expect(sent).toBeLessThanOrEqual(2);

  await page.unroute("**/api/tasks?state=unsorted");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.locator(".sort-original")).toHaveText("Caught elsewhere");
});

test("AC-006.5 a failed move isn't still shown after skipping the project and coming back", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "A stuck project");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");
  await failOnce(page, "**/api/projects/*/move");
  await use(page.getByRole("button", { name: "Move to Later, A stuck project" }));
  await expect(page.getByText("Not saved. Nothing changed.")).toBeVisible();
  await use(page.getByRole("button", { name: "Skip this project, A stuck project" }));
  await use(page.getByRole("button", { name: "Go back to it" }));
  await expect(page.locator("h3").filter({ hasText: "A stuck project" })).toBeVisible();
  await expect(page.getByText("Not saved. Nothing changed.")).toHaveCount(0);
});
