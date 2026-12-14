import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  createProjectByRequest,
  moveByRequest,
  moveProjectByRequest,
  placesOn,
  setDates,
  signUpByHand,
  todayOn,
} from "./setup.ts";

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test("AC-005.9 a project whose only task waits says 1 coming back, and isn't asked about", async ({
  page,
  use,
}, testInfo) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");

  const waiting = await addStepByRequest(page, project.id, "Paint the fence", place.id);
  await setDates(page, waiting.id, { bringBackOn: addDays(today, 1) });

  await page.goto("/projects");
  const row = page.locator(`[data-project="${project.id}"]`);
  await expect(row).toContainText("1 coming back");
  await expect(row).not.toContainText("Stuck");

  // Ticking the last visible task leaves the project waiting, so it isn't asked about.
  const visible = await addStepByRequest(page, project.id, "Fix the gate", place.id);
  await page.goto("/ready");
  await expect(page.getByText("Paint the fence")).toHaveCount(0);
  if (testInfo.project.name.startsWith("desktop")) {
    await page.clock.install();
  }
  await use(page.getByRole("checkbox", { name: `Tick ${visible.words}` }));
  if (testInfo.project.name.startsWith("desktop")) {
    await page.clock.fastForward(6_000);
  } else {
    await page.waitForTimeout(6_000);
  }
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
});

test("AC-005.9 the project page groups its tasks, each showing once", async ({ page }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");

  await addStepByRequest(page, project.id, "Ready one", place.id);
  const waiting = await addStepByRequest(page, project.id, "Waiting one", place.id);
  await setDates(page, waiting.id, { bringBackOn: addDays(today, 2) });
  const withOthers = await addStepByRequest(page, project.id, "With someone", place.id);
  await moveByRequest(page, withOthers.id, "with_others", { withWhom: "Sam" });
  const later = await addStepByRequest(page, project.id, "Later one", place.id);
  await moveByRequest(page, later.id, "later");
  const done = await addStepByRequest(page, project.id, "Done one", place.id);
  await moveByRequest(page, done.id, "done");

  await page.goto(`/projects/${project.id}`);
  const groups = page.locator(".project-group");
  await expect(groups.locator("h2")).toHaveText(["Ready", "With others", "Coming back", "Later"]);
  await expect(page.getByText("Ready one", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Waiting one", { exact: true })).toHaveCount(1);
  await expect(page.getByText("With someone", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Later one", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Done one", { exact: true })).toHaveCount(1);
  const comingBackGroup = groups.filter({ hasText: "Coming back" });
  await expect(comingBackGroup).toContainText("Waiting one");
});

test("AC-005.10 a task in a Later project whose day has come stays in Later", async ({ page }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const waiting = await addStepByRequest(page, project.id, "Waiting on the project", place.id);
  await moveByRequest(page, waiting.id, "later");
  await moveProjectByRequest(page, project.id, "active", "later");
  await setDates(page, waiting.id, { bringBackOn: today });

  await page.goto(`/projects/${project.id}`);
  const laterGroup = page.locator(".project-group").filter({ hasText: "Later" });
  await expect(laterGroup).toContainText("Waiting on the project");
  await expect(page.getByText("Coming back", { exact: true })).toHaveCount(0);
});

test("AC-005.10 Make active says how many tasks went to Unsorted", async ({ page, use }) => {
  await signUpByHand(page);
  const today = await todayOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const waiting = await addStepByRequest(page, project.id, "Waiting on the project", place.id);
  await moveByRequest(page, waiting.id, "later");
  await moveProjectByRequest(page, project.id, "active", "later");
  await setDates(page, waiting.id, { bringBackOn: today });

  await page.goto("/later");
  const row = page.locator(`[data-list-task="${project.id}"]`);
  await expect(row).toBeVisible();
  await use(row.getByRole("button", { name: "Make active" }));
  await expect(
    page.getByText("Made active. 1 task's day has come, so it's in Unsorted."),
  ).toBeVisible();
});
