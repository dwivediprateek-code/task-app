import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  createProjectByRequest,
  moveByRequest,
  placesOn,
  signUpByHand,
} from "./setup.ts";

test("AC-004.1 with no active projects the screen says so and offers Add a project", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.getByText("No active projects yet.")).toBeVisible();
  await expectAccessible();

  await use(page.getByRole("button", { name: "Add a project" }));
  await expect(page.getByLabel("Name")).toBeVisible();
  await expect(page.getByLabel("Done when")).toBeVisible();
});

test("AC-004.1 a project's name and Done when are checked, saved, opened and edited", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await page.goto("/projects");
  await use(page.getByRole("button", { name: "Add a project" }));

  await use(page.getByRole("button", { name: "Add project" }));
  await expect(page.getByText("Write a project name.")).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();

  await page.getByLabel("Name").fill("n".repeat(121));
  await use(page.getByRole("button", { name: "Add project" }));
  await expect(page.getByText("Shorten the name by 1 character.")).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();

  await page.getByLabel("Name").fill("Japan trip");
  await page.getByLabel("Done when").fill("d".repeat(301));
  await use(page.getByRole("button", { name: "Add project" }));
  await expect(page.getByText('Shorten "Done when" by 1 character.')).toBeVisible();
  await expect(page.getByLabel("Done when")).toBeFocused();

  await page.getByLabel("Done when").fill("Flights, passports and insurance");
  await use(page.getByRole("button", { name: "Add project" }));
  await expect(page.getByRole("heading", { name: "Japan trip" })).toBeVisible();
  await expect(page.getByText("Done when: Flights, passports and insurance")).toBeVisible();

  await use(page.getByRole("button", { name: "Edit" }));
  await page.getByLabel("Name").fill("");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("Write a project name.")).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();

  await page.getByLabel("Name").fill("Japan trip 2027");
  await page.getByLabel("Done when").fill("Everything is booked");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByRole("heading", { name: "Japan trip 2027" })).toBeVisible();
  await expect(page.getByText("Done when: Everything is booked")).toBeVisible();

  await page.goto("/projects");
  await expect(page.getByRole("link", { name: /Japan trip 2027/ })).toBeVisible();
  await expect(page.getByText("Stuck: no next step")).toBeVisible();
});

test("AC-004.1 two projects may share a name", async ({ page }) => {
  await signUpByHand(page);
  await createProjectByRequest(page, "Japan trip");
  await createProjectByRequest(page, "Japan trip");

  await page.goto("/projects");
  const rows = page.locator("[data-project]");
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "Japan trip" })).toHaveCount(2);
});

test("AC-004.5 stuck projects come first, in words as well as colour", async ({ page }) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");

  await createProjectByRequest(page, "Zebra fence");
  const moving = await createProjectByRequest(page, "Apple trip");
  await addStepByRequest(page, moving.id, "Book the flights", computer.id);

  await page.goto("/projects");
  const rows = page.locator("[data-project]");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Zebra fence");
  await expect(rows.nth(0)).toContainText("Stuck: no next step");
  await expect(rows.nth(1)).toContainText("Apple trip");
  await expect(rows.nth(1)).toContainText("1 ready");
});

test("AC-004.12 a failed load says so and offers Try again", async ({ page, use }) => {
  await signUpByHand(page);
  await page.route("**/api/projects", (route) =>
    route.request().method() === "GET" ? route.abort() : route.continue(),
  );
  await page.goto("/projects");
  await expect(page.getByText("Couldn't load the projects.")).toBeVisible();

  await page.unroute("**/api/projects");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("No active projects yet.")).toBeVisible();
});

test("AC-004.12 a failed save keeps what was typed and offers Try again", async ({ page, use }) => {
  await signUpByHand(page);
  await page.goto("/projects");
  await use(page.getByRole("button", { name: "Add a project" }));
  await page.getByLabel("Name").fill("Garden fence");
  await page.getByLabel("Done when").fill("The back fence is replaced");

  await page.route("**/api/projects", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await use(page.getByRole("button", { name: "Add project" }));
  await expect(page.getByText("Not saved. Your project is still here.")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Garden fence");
  await expect(page.getByLabel("Done when")).toHaveValue("The back fence is replaced");

  await page.unroute("**/api/projects");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByRole("heading", { name: "Garden fence" })).toBeVisible();
});

test("AC-004.2 a step and a place are both required, said beside them, and focus moves", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Garden fence");
  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Add a step" }));

  await use(page.getByRole("button", { name: "Add step" }));
  await expect(page.getByText("Write the first step.")).toBeVisible();
  await expect(page.getByText("Choose a place.")).toBeVisible();
  await expect(page.getByLabel("Step")).toBeFocused();

  await page.getByLabel("Step").fill("Order the panels");
  await use(page.getByRole("button", { name: "Add step" }));
  await expect(page.getByText("Choose a place.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeFocused();
});

test("AC-004.2 the box clears after each step, so several can be added in a row", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Garden fence");
  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Add a step" }));

  const step = page.getByLabel("Step");
  for (const words of ["Order the panels", "Dig the posts", "Paint the fence"]) {
    await step.fill(words);
    await page.getByRole("radio", { name: "Computer" }).check({ force: true });
    await use(page.getByRole("button", { name: "Add step" }));
    await expect(step).toHaveValue("");
    await expect(page.getByText(words)).toBeVisible();
  }
});

test("AC-004.3 a Ready task in a project ticks and undoes like the same task in Ready", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("checkbox", { name: "Tick Order the panels" }));
  const row = page.locator(`[data-project-task="${task.id}"]`);
  await expect(row).toHaveClass(/ready-task-done/);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();

  await use(page.getByRole("button", { name: "Undo" }));
  await expect(row).not.toHaveClass(/ready-task-done/);
  await expect(page.getByRole("checkbox", { name: "Tick Order the panels" })).toBeVisible();
});

test("AC-004.3 Done starts closed, with its count", async ({ page, use }) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveByRequest(page, task.id, "done");

  await page.goto(`/projects/${project.id}`);
  const summary = page.getByText("Done (1)");
  await expect(summary).toBeVisible();
  await expect(page.getByText("Order the panels")).toBeHidden();

  await use(summary);
  await expect(page.getByText("Order the panels")).toBeVisible();
});

test("AC-004.3 opening a task from a project and closing it comes back with focus", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("link", { name: "Order the panels" }));
  await expect(page.getByRole("heading", { name: "Order the panels" })).toBeVisible();
  await use(page.getByRole("button", { name: "Close" }));

  await expect(page.getByRole("heading", { name: "Garden fence" })).toBeVisible();
  await expect(page.locator(`[data-project-task="${task.id}"] .ready-words`)).toBeFocused();
});
