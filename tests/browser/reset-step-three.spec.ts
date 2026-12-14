import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  createProjectByRequest,
  editTaskByRequest,
  moveByRequest,
  placesOn,
  signUpByHand,
  startResetByRequest,
  waitForHeading,
} from "./setup.ts";

test("AC-006.5 each answer gives a stuck project its next step, and Open comes back", async ({
  page,
  use,
  expectAccessible,
}, testInfo) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");

  const aaa = await createProjectByRequest(page, "Aaa stuck");
  await createProjectByRequest(page, "Bbb stuck");
  await createProjectByRequest(page, "Ccc stuck");
  const ddd = await createProjectByRequest(page, "Ddd stuck");
  // A Later task leaves a project stuck, and finishing it must ask what to do with that task.
  const later = await catchByRequest(page, "Later task");
  await moveByRequest(page, later, "later");
  await editTaskByRequest(page, later, { projectId: ddd.id });

  const view = await startResetByRequest(page);
  expect(view.reset?.at).toBe(3);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");
  await expectAccessible();

  // Nothing filled in is said beside each field.
  await use(page.locator("button").filter({ hasText: "Add step" }));
  await expect(page.getByText("Write the first step.")).toBeVisible();
  await expect(page.getByText("Choose a place.")).toBeVisible();

  await page.getByLabel("Step", { exact: true }).fill("Order the panels");
  await page.getByLabel("Computer").check();
  await use(page.locator("button").filter({ hasText: "Add step" }));
  await expect(page.getByText("The next step is in Aaa stuck.")).toBeVisible();

  // Open returns to the same step.
  await use(page.locator("a").filter({ hasText: "Open" }).first());
  await expect(page.locator("h1").filter({ hasText: "Aaa stuck" })).toBeVisible();
  expect(aaa.id).toBeTruthy();
  if (testInfo.project.name.startsWith("phone")) {
    await use(page.locator("a").filter({ hasText: "Back" }).first());
  } else {
    await page.goBack();
  }
  await waitForHeading(page, "Give every project a next step");

  // Handing over needs a name, said beside it.
  await expect(page.getByText("Bbb stuck", { exact: true })).toBeVisible();
  await page.getByLabel("Someone else").check();
  await page.getByLabel("What you're waiting for").fill("Ask Sam for the keys");
  await use(page.locator("button").filter({ hasText: "Add step" }));
  await expect(page.getByText("Write who has it.")).toBeVisible();
  await page.getByLabel("Name").fill("Sam");
  await use(page.locator("button").filter({ hasText: "Add step" }));
  await expect(page.getByText("Handed over: Sam has the next step in Bbb stuck.")).toBeVisible();

  // Moving a project to Later resolves it here, and it appears in step 5 later.
  await expect(page.getByText("Ccc stuck", { exact: true })).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Move to Later" }));
  await expect(page.getByText("Ccc stuck is in Later.")).toBeVisible();

  // Finishing a project with a Later task asks what to do with it.
  await expect(page.getByText("Ddd stuck", { exact: true })).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Finish it" }));
  await expect(page.getByText("1 task is still open.")).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Mark them all done" }));

  await waitForHeading(page, "You're reset");
  await expect(page.getByText(/Ddd stuck is finished\./)).toBeVisible();
});

test("AC-006.5 skipped projects wait for the end of the step", async ({ page, use }) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "Aaa stuck");
  await createProjectByRequest(page, "Bbb stuck");
  await startResetByRequest(page);
  await page.goto("/reset/step");
  await waitForHeading(page, "Give every project a next step");

  await use(page.locator("button").filter({ hasText: "Skip this project" }));
  await expect(page.getByText("Bbb stuck", { exact: true })).toBeVisible();
  await use(page.locator("button").filter({ hasText: "Skip this project" }));
  await expect(page.getByText("2 projects are still stuck.")).toBeVisible();
  await expect(page.locator("button").filter({ hasText: "Skip this step" })).toBeVisible();

  await use(page.locator("button").filter({ hasText: "Go back to them" }));
  await expect(page.getByText("Aaa stuck", { exact: true })).toBeVisible();
});
