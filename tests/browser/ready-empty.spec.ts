import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  catchByRequest,
  createProjectByRequest,
  getProjectByRequest,
  moveByRequest,
  placesOn,
  signUpByHand,
} from "./setup.ts";

async function openReady(page: import("@playwright/test").Page) {
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
}

test("AC-004.7 with nothing ready, a stuck project leads the list and opens its page", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const moving = await createProjectByRequest(page, "Japan trip");
  const stuck = await createProjectByRequest(page, "Garden fence");
  const places = await placesOn(page);
  const place = places[0];
  if (!place) throw new Error("the default places are missing");
  const step = await addStepByRequest(page, moving.id, "Book the flights", place.id);
  await moveByRequest(page, step.id, "later");

  await openReady(page);
  await expect(page.getByText("Nothing is ready")).toBeVisible();
  const projects = page.getByRole("region", { name: "Projects" });
  await expect(projects).toBeVisible();
  await expect(projects.getByRole("link")).toHaveCount(2);
  await expect(projects.getByRole("link").first()).toContainText("Garden fence");
  await expect(projects.getByRole("link").first()).toContainText("Stuck: no next step");
  await expectAccessible();

  await use(projects.getByRole("link", { name: /Garden fence/ }));
  await expect(page.getByRole("heading", { name: "Garden fence" })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/projects/${stuck.id}$`));
  expect((await getProjectByRequest(page, stuck.id)).tasks).toHaveLength(0);
});

test("AC-004.7 with loose ends, sorting comes first and the projects still lead on", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "Garden fence");
  await catchByRequest(page, "Something to sort");

  await openReady(page);
  await expect(page.getByText("Nothing is ready")).toBeVisible();
  const start = page.getByRole("link", { name: "Start sorting" });
  const projects = page.getByRole("region", { name: "Projects" });
  await expect(start).toBeVisible();
  await expect(projects).toBeVisible();

  // Sorting is offered first, so it comes before the projects in reading order.
  const sortingBox = await start.boundingBox();
  const projectsBox = await projects.boundingBox();
  expect((sortingBox?.y ?? 0) < (projectsBox?.y ?? 0)).toBe(true);

  await use(page.getByRole("link", { name: /Garden fence/ }));
  await expect(page.getByRole("heading", { name: "Garden fence" })).toBeVisible();
});

test("AC-004.7 with neither loose ends nor projects, Ready only offers catching a thought", async ({
  page,
}) => {
  await signUpByHand(page);
  await openReady(page);

  await expect(page.getByText("Nothing is ready")).toBeVisible();
  await expect(page.getByRole("link", { name: "Catch a thought" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start sorting" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Projects" })).toHaveCount(0);
});
