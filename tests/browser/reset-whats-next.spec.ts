import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  createProjectByRequest,
  editTaskByRequest,
  moveByRequest,
  moveProjectByRequest,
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

test("AC-006.11 marking the last next step done asks what's next, and Not now still counts", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const project = await createProjectByRequest(page, "Move house");
  const handed = await catchByRequest(page, "Ask the solicitor");
  await moveByRequest(page, handed, "with_others", { withWhom: "Sam" });
  await setDates(page, handed, { handedOverOn: daysAway(today, -8) });
  await editTaskByRequest(page, handed, { projectId: project.id });

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Chase what's with others");
  await use(page.locator("button").filter({ hasText: "Done" }).first());

  await expect(page.getByText("What's next for Move house?")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Not now" }));
  await waitForHeading(page, "You're reset");
});

test("AC-006.11 deleting a Later task that kept a project unstuck asks what's next", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const project = await createProjectByRequest(page, "Garden fence");
  const later = await catchByRequest(page, "Order the panels");
  await moveByRequest(page, later, "later");
  await setDates(page, later, { bringBackOn: daysAway(today, 1) });
  await editTaskByRequest(page, later, { projectId: project.id });

  const view = await startResetByRequest(page);
  expect(view.reset?.at).toBe(2);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look at last week and next week");
  await use(page.locator("button").filter({ hasText: "Looks right" }));
  await waitForHeading(page, "Look through Later");
  await use(page.locator("button").filter({ hasText: /^Delete$/ }));

  await expect(page.getByText("What's next for Garden fence?")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Project finished" }));
  await waitForHeading(page, "You're reset");
});

test("AC-006.11 making a Later project active asks what's next, and it can be finished", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "A later project");
  await moveProjectByRequest(page, project.id, "active", "later");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Look through Later");

  await use(page.locator("button").filter({ hasText: "Make ready" }));
  await expect(page.getByText("What's next for A later project?")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Project finished" }));
  await waitForHeading(page, "You're reset");
});

test("AC-006.11 a project already stuck before the answer is not asked about again", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Already stuck");
  const later = await catchByRequest(page, "A later task");
  await moveByRequest(page, later, "later");
  await editTaskByRequest(page, later, { projectId: project.id });

  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");
  await use(page.locator("button").filter({ hasText: "Skip this step" }));
  await waitForHeading(page, "Look through Later");

  await use(page.locator("button").filter({ hasText: /^Delete$/ }));
  await expect(page.getByText("What's next for Already stuck?")).toHaveCount(0);
});
