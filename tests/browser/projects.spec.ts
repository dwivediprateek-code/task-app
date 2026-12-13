import { expect, test } from "./app-test.ts";
import { addStepByRequest, createProjectByRequest, placesOn, signUpByHand } from "./setup.ts";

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
