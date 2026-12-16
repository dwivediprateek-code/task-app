import { expect, test } from "./app-test.ts";
import {
  accountIdOn,
  addStepByRequest,
  catchByRequest,
  createProjectByRequest,
  editTaskByRequest,
  fileByRequest,
  getProjectByRequest,
  listByRequest,
  listProjectsByRequest,
  moveByRequest,
  moveProjectByRequest,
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
  // With no saved copy, a refused load shows the message; remove the copy the app saved earlier.
  await page.evaluate(
    (accountId) =>
      new Promise<void>((resolve, reject) => {
        const serialized = JSON.stringify(["projects", accountId]);
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction("copies", "readwrite");
          const copies = transaction.objectStore("copies");
          const all = copies.getAll();
          all.onsuccess = () => {
            for (const copy of all.result as Array<{ account: string; key: string }>) {
              if (copy.key === serialized) copies.delete([copy.account, copy.key]);
            }
          };
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    await accountIdOn(page),
  );
  await page.route("**/api/projects", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          status: 400,
          contentType: "application/json",
          headers: { "taskapp-version": "test" },
          body: JSON.stringify({ code: "bad_request" }),
        })
      : route.continue(),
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

test("AC-004.8 finishing asks how many are still open, and Mark them all done finishes", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const open = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  const finished = await addStepByRequest(page, project.id, "Dig the posts", computer.id);
  await moveByRequest(page, finished.id, "done");

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Finish" }));
  const dialog = page.getByRole("dialog", { name: "Finish this project?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("1 task is still open.")).toBeVisible();
  await expectAccessible();

  await use(dialog.getByRole("button", { name: "Mark them all done" }));
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.getByText("No active projects yet.")).toBeVisible();

  const after = await getProjectByRequest(page, project.id);
  expect(after.state).toBe("finished");
  expect(after.tasks.map((task) => task.state)).toEqual(["done", "done"]);
  const ready = await listByRequest(page, "ready");
  expect(ready.map((task) => task.id)).not.toContain(open.id);
});

test('AC-004.8 "Keep them without a project" finishes the project and keeps the task', async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Finish" }));
  const dialog = page.getByRole("dialog", { name: "Finish this project?" });
  await expect(dialog.getByText("1 task is still open.")).toBeVisible();
  await use(dialog.getByRole("button", { name: "Keep them without a project" }));

  await expect(page.getByText("No active projects yet.")).toBeVisible();
  const after = await getProjectByRequest(page, project.id);
  expect(after.state).toBe("finished");
  expect(after.tasks).toEqual([]);

  const ready = await listByRequest(page, "ready");
  const kept = ready.find((item) => item.id === task.id);
  expect(kept?.projectId).toBeNull();
});

test("AC-004.9 moving to Later hides its tasks, and Make active brings them back", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Move to Later" }));
  await expect(page.getByText("In Later.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Make active" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a step" })).toHaveCount(0);
  expect((await getProjectByRequest(page, project.id)).state).toBe("later");

  await page.goto("/ready");
  await expect(page.getByText("Order the panels")).toHaveCount(0);

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Make active" }));
  await expect(page.getByText("In Later.")).toHaveCount(0);

  await page.goto("/ready");
  await expect(page.getByText("Order the panels")).toBeVisible();
});

test("AC-004.10 deleting says how many tasks and how many are done, and Delete them too trashes them", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const open = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  const finished = await addStepByRequest(page, project.id, "Dig the posts", computer.id);
  await moveByRequest(page, finished.id, "done");

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Delete" }));
  const dialog = page.getByRole("dialog", { name: "Delete this project?" });
  await expect(dialog.getByText("It has 2 tasks, and 1 is done.")).toBeVisible();
  await use(dialog.getByRole("button", { name: "Delete them too" }));

  await expect(page.getByText("No active projects yet.")).toBeVisible();
  expect((await getProjectByRequest(page, project.id)).state).toBe("trashed");

  const trash = await listByRequest(page, "trashed");
  for (const id of [open.id, finished.id]) {
    const item = trash.find((task) => task.id === id);
    expect(item?.trashedWithProject).toBe(true);
  }
});

test('AC-004.10 "Keep them without a project" deletes only the project', async ({ page, use }) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Delete" }));
  const dialog = page.getByRole("dialog", { name: "Delete this project?" });
  await expect(dialog.getByText("It has 1 task, and it isn't done.")).toBeVisible();
  await use(dialog.getByRole("button", { name: "Keep them without a project" }));

  await expect(page.getByText("No active projects yet.")).toBeVisible();
  expect((await getProjectByRequest(page, project.id)).state).toBe("trashed");

  const ready = await listByRequest(page, "ready");
  expect(ready.find((item) => item.id === task.id)?.projectId).toBeNull();
});

test("AC-004.8 Cancel leaves the project and its tasks as they were", async ({ page, use }) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Finish" }));
  const dialog = page.getByRole("dialog", { name: "Finish this project?" });
  await use(dialog.getByRole("button", { name: "Cancel" }));
  await expect(dialog).toBeHidden();

  await expect(page.getByRole("heading", { name: "Garden fence" })).toBeVisible();
  const after = await getProjectByRequest(page, project.id);
  expect(after.state).toBe("active");
  expect(after.tasks.map((item) => item.id)).toEqual([task.id]);
  expect((await listByRequest(page, "ready")).find((item) => item.id === task.id)).toBeDefined();
});

test("AC-004.8 and AC-004.10 with nothing to ask, Finish and Delete act at once", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveByRequest(page, task.id, "done");
  const empty = await createProjectByRequest(page, "Bare project");

  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Finish" }));
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await getProjectByRequest(page, project.id)).state).toBe("finished");

  await page.goto(`/projects/${empty.id}`);
  await use(page.getByRole("button", { name: "Delete" }));
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await getProjectByRequest(page, empty.id)).state).toBe("trashed");
});

test("AC-004.12 a project changed elsewhere says so, shows it now and changes nothing", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.goto(`/projects/${project.id}`);
  await moveProjectByRequest(page, project.id, "active", "later");
  await use(page.getByRole("button", { name: "Finish" }));

  await expect(
    page.getByText("This project changed somewhere else. Here it is now."),
  ).toBeVisible();
  await expect(page.getByText("In Later.")).toBeVisible();

  const after = await getProjectByRequest(page, project.id);
  expect(after.state).toBe("later");
  expect(after.tasks.map((item) => item.id)).toEqual([task.id]);
});

test("AC-004.12 a failed finish keeps the question and Try again finishes once", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  await addStepByRequest(page, project.id, "Order the panels", computer.id);

  await page.route("**/api/projects/*/move", (route) => {
    const body = route.request().postDataJSON() as { tasks?: string };
    return body.tasks ? route.abort() : route.continue();
  });
  await page.goto(`/projects/${project.id}`);
  await use(page.getByRole("button", { name: "Finish" }));
  const dialog = page.getByRole("dialog", { name: "Finish this project?" });
  await use(dialog.getByRole("button", { name: "Mark them all done" }));
  await expect(dialog.getByText("Not saved. Nothing changed.")).toBeVisible();

  await page.unroute("**/api/projects/*/move");
  await use(dialog.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("No active projects yet.")).toBeVisible();

  const after = await getProjectByRequest(page, project.id);
  expect(after.state).toBe("finished");
  expect(after.tasks.map((task) => task.state)).toEqual(["done"]);
});

test("AC-004.9 a project in Later is marked Project, and Make active brings its tasks back", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveProjectByRequest(page, project.id, "active", "later");

  await page.goto("/later");
  const row = page.locator(`[data-list-task="${project.id}"]`);
  await expect(row.getByText("Project")).toBeVisible();
  await use(row.getByRole("button", { name: "Make active" }));

  await expect(row).toHaveCount(0);
  expect((await getProjectByRequest(page, project.id)).state).toBe("active");
  await page.goto("/ready");
  await expect(page.getByText("Order the panels")).toBeVisible();
});

test("AC-004.8 a finished project is in Done, marked Project, and Reopen makes it active", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveByRequest(page, task.id, "done");
  await moveProjectByRequest(page, project.id, "active", "finished");

  await page.goto("/done");
  const row = page.locator(`[data-list-task="${project.id}"]`);
  await expect(row.getByText("Project")).toBeVisible();
  await use(row.getByRole("button", { name: "Reopen" }));

  expect((await getProjectByRequest(page, project.id)).state).toBe("active");
  expect((await getProjectByRequest(page, project.id)).tasks[0]?.state).toBe("done");
});

test("AC-004.10 a deleted project and its tasks are in Trash, marked, and Restore brings both back", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveProjectByRequest(page, project.id, "active", "trashed", "delete");

  await page.goto("/trash");
  const projectRow = page.locator(`[data-list-task="${project.id}"]`);
  const taskRow = page.locator(`[data-list-task="${task.id}"]`);
  await expect(projectRow.getByText("Project")).toBeVisible();
  await expect(taskRow.getByText("Deleted with Garden fence")).toBeVisible();

  await use(projectRow.getByRole("button", { name: "Restore" }));
  await expect(page.getByText("Restored.")).toBeVisible();
  expect((await getProjectByRequest(page, project.id)).state).toBe("active");
  expect((await getProjectByRequest(page, project.id)).tasks.map((item) => item.id)).toEqual([
    task.id,
  ]);
});

test("AC-004.10 a task restored alone while its project is in Trash comes back without it and says so", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveProjectByRequest(page, project.id, "active", "trashed", "delete");

  await page.goto("/trash");
  const taskRow = page.locator(`[data-list-task="${task.id}"]`);
  await use(taskRow.getByRole("button", { name: "Restore" }));

  await expect(page.getByText("It left Garden fence, which is in Trash.")).toBeVisible();
  const ready = await listByRequest(page, "ready");
  expect(ready.find((item) => item.id === task.id)?.projectId).toBeNull();
});

test("AC-004.9 reopening a Done task whose project is finished brings it back without the project", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveByRequest(page, task.id, "done");
  await moveProjectByRequest(page, project.id, "active", "finished");

  await page.goto("/done");
  const taskRow = page.locator(`[data-list-task="${task.id}"]`);
  await use(taskRow.getByRole("button", { name: "Reopen" }));

  await expect(page.getByText("It left Garden fence, which is finished.")).toBeVisible();
  const ready = await listByRequest(page, "ready");
  expect(ready.find((item) => item.id === task.id)?.projectId).toBeNull();
});

test("AC-004.8 a hidden task says which Later project hides it", async ({ page, use }) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveByRequest(page, task.id, "done");
  await moveProjectByRequest(page, project.id, "active", "later");

  await page.goto("/done");
  const taskRow = page.locator(`[data-list-task="${task.id}"]`);
  await use(taskRow.getByRole("button", { name: "Reopen" }));

  await expect(
    page.getByText(
      "It's in Garden fence, which is in Later, so it's hidden until you make that active.",
    ),
  ).toBeVisible();
  expect((await listByRequest(page, "ready")).find((item) => item.id === task.id)).toBeUndefined();
  const after = await getProjectByRequest(page, project.id);
  expect(after.tasks.find((item) => item.id === task.id)?.state).toBe("ready");
});

test("AC-004.10 deleting a Later project asks about its tasks, and Delete them too takes them", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveProjectByRequest(page, project.id, "active", "later");

  await page.goto("/later");
  const row = page.locator(`[data-list-task="${project.id}"]`);
  await use(row.getByRole("button", { name: "Delete" }));
  const dialog = page.getByRole("dialog", { name: "Delete this project?" });
  await expect(dialog.getByText("It has 1 task, and it isn't done.")).toBeVisible();
  await use(dialog.getByRole("button", { name: "Delete them too" }));

  await expect(row).toHaveCount(0);
  expect((await getProjectByRequest(page, project.id)).state).toBe("trashed");
  const trash = await listByRequest(page, "trashed");
  expect(trash.find((item) => item.id === task.id)?.trashedWithProject).toBe(true);
});

test("AC-004.8 and AC-004.10 the counts on More include projects", async ({ page }) => {
  await signUpByHand(page);
  const later = await createProjectByRequest(page, "Later project");
  await moveProjectByRequest(page, later.id, "active", "later");
  const finished = await createProjectByRequest(page, "Finished project");
  await moveProjectByRequest(page, finished.id, "active", "finished");
  const trashed = await createProjectByRequest(page, "Trashed project");
  await moveProjectByRequest(page, trashed.id, "active", "trashed");

  await page.goto("/more");
  await expect(page.locator(".more-link").filter({ hasText: "Later" })).toContainText("1");
  await expect(page.locator(".more-link").filter({ hasText: "Done" })).toContainText("1");
  await expect(page.locator(".more-link").filter({ hasText: "Trash" })).toContainText("1");
});

test("AC-004.11 a task's project is shown, and can be changed to another or None", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const first = await createProjectByRequest(page, "Garden fence");
  const second = await createProjectByRequest(page, "Japan trip");
  const task = await addStepByRequest(page, first.id, "Order the panels", computer.id);

  await page.goto(`/tasks/${task.id}`);
  const select = page.getByLabel("Project", { exact: true });
  await expect(select).toHaveValue(first.id);
  await select.selectOption(second.id);
  await use(page.getByRole("button", { name: "Save changes" }));
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  expect((await getProjectByRequest(page, second.id)).tasks.map((item) => item.id)).toEqual([
    task.id,
  ]);

  await select.selectOption("");
  await use(page.getByRole("button", { name: "Save changes" }));
  const ready = await listByRequest(page, "ready");
  expect(ready.find((item) => item.id === task.id)?.projectId).toBeNull();
});

test("AC-004.11 a project in Later is still listed on its task", async ({ page }) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  await moveProjectByRequest(page, project.id, "active", "later");

  await page.goto(`/tasks/${task.id}`);
  const select = page.getByLabel("Project", { exact: true });
  await expect(select).toHaveValue(project.id);
  await expect(select.locator("option").filter({ hasText: "Garden fence" })).toHaveCount(1);
});

test("AC-004.12 a project no longer active is refused, and the task keeps its old project", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const task = await fileByRequest(page, {
    original: "Call the plumber",
    placeId: computer.id,
  });
  const target = await createProjectByRequest(page, "Garden fence");

  await page.goto(`/tasks/${task.id}`);
  const select = page.getByLabel("Project", { exact: true });
  // Choose while it is still active, then have it move to Later behind this screen's back: the
  // save must still be refused. Choosing after the move would race the projects refresh.
  await select.selectOption(target.id);
  await moveProjectByRequest(page, target.id, "active", "later");
  await use(page.getByRole("button", { name: "Save changes" }));

  await expect(page.getByText("That project isn't active any more.")).toBeVisible();
  await expect(select).toHaveValue("");
  const ready = await listByRequest(page, "ready");
  expect(ready.find((item) => item.id === task.id)?.projectId).toBeNull();
});

test("AC-004.11 a project set on another device survives saving the words here", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await fileByRequest(page, {
    original: "Call the plumber",
    placeId: computer.id,
  });

  await page.goto(`/tasks/${task.id}`);
  await editTaskByRequest(page, task.id, { projectId: project.id });
  await page.getByLabel("First step").fill("Call the plumber today");
  await use(page.getByRole("button", { name: "Save changes" }));

  const ready = await listByRequest(page, "ready");
  const saved = ready.find((item) => item.id === task.id);
  expect(saved?.words).toBe("Call the plumber today");
  expect(saved?.projectId).toBe(project.id);
});

test("AC-004.2 Ready shows a task's project under its words", async ({ page }) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Garden fence");
  const inProject = await addStepByRequest(page, project.id, "Order the panels", computer.id);
  const loose = await fileByRequest(page, {
    original: "Call the plumber",
    placeId: computer.id,
  });

  await page.goto("/ready");
  await expect(
    page.locator(`[data-ready-task="${inProject.id}"]`).getByText("Garden fence"),
  ).toBeVisible();
  await expect(
    page.locator(`[data-ready-task="${loose.id}"]`).getByText("Garden fence"),
  ).toHaveCount(0);
});

test("AC-004.4 choosing an active project files the task into it, and the next card starts at None", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await catchByRequest(page, "Order the panels");
  await catchByRequest(page, "Call the plumber");

  await page.goto("/sort");
  await expect(page.getByLabel("First step")).toHaveValue("Order the panels");
  await page.getByLabel("Project", { exact: true }).selectOption(project.id);
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(page.getByRole("button", { name: "File it" }));

  await expect(page.getByLabel("First step")).toHaveValue("Call the plumber");
  await expect(page.getByLabel("Project", { exact: true })).toHaveValue("");
  expect((await getProjectByRequest(page, project.id)).tasks.map((item) => item.id)).toContain(
    task,
  );
});

test("AC-004.4 choosing None files the task into no project", async ({ page, use }) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Garden fence");
  const task = await catchByRequest(page, "Order the panels");

  await page.goto("/sort");
  await page.getByLabel("Project", { exact: true }).selectOption(project.id);
  await page.getByLabel("Project", { exact: true }).selectOption("");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(page.getByRole("button", { name: "File it" }));

  const ready = await listByRequest(page, "ready");
  expect(ready.find((item) => item.id === task)?.projectId).toBeNull();
});

test("AC-004.4 a new project starts with the words and saves the name I change", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Order the panels for the garden fence");

  await page.goto("/sort");
  await page.getByLabel("Project", { exact: true }).selectOption({ label: "New project…" });
  const name = page.getByLabel("New project's name");
  await expect(name).toHaveValue("Order the panels for the garden fence");
  await name.fill("Garden fence");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();

  const made = (await listProjectsByRequest(page)).find(
    (project) => project.name === "Garden fence",
  );
  expect(made).toBeTruthy();
  if (!made) throw new Error("the card made no project");
  expect((await getProjectByRequest(page, made.id)).tasks.map((item) => item.words)).toEqual([
    "Order the panels for the garden fence",
  ]);
});

test("AC-004.4 a new project without a name says so and makes nothing", async ({ page, use }) => {
  await signUpByHand(page);
  await catchByRequest(page, "Order the panels");

  await page.goto("/sort");
  await page.getByLabel("Project", { exact: true }).selectOption({ label: "New project…" });
  await page.getByLabel("New project's name").fill("");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(page.getByRole("button", { name: "File it" }));

  await expect(page.getByText("Write a name for the new project.")).toBeVisible();
  await expect(page.getByLabel("New project's name")).toBeFocused();
  expect(await listProjectsByRequest(page)).toHaveLength(0);
});

test("AC-004.4 a project that is no longer active is refused, and the card asks me to choose again", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const later = await createProjectByRequest(page, "Garden fence");
  const active = await createProjectByRequest(page, "Japan trip");
  const task = await catchByRequest(page, "Pack the bags");

  await page.goto("/sort");
  await expect(
    page.getByLabel("Project", { exact: true }).locator(`option[value="${later.id}"]`),
  ).toHaveCount(1);
  await moveProjectByRequest(page, later.id, "active", "later");
  await page.getByLabel("Project", { exact: true }).selectOption(later.id);
  await page.getByLabel("First step").fill("Pack the bags and the passports");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(page.getByRole("button", { name: "File it" }));

  await expect(
    page.getByText("That project is gone or is no longer active. Choose another."),
  ).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveValue("Pack the bags and the passports");
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  expect((await getProjectByRequest(page, later.id)).tasks.map((item) => item.id)).not.toContain(
    task,
  );

  await page.getByLabel("Project", { exact: true }).selectOption(active.id);
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  expect((await getProjectByRequest(page, active.id)).tasks.map((item) => item.id)).toContain(task);
});

test("AC-004.4 pressing File it twice makes one project and leaves the next card alone", async ({
  page,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Order the panels");
  await catchByRequest(page, "Call the plumber");
  let files = 0;
  await page.route("**/api/tasks/*/sort", async (route) => {
    files += 1;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return route.continue();
  });

  await page.goto("/sort");
  await page.getByLabel("Project", { exact: true }).selectOption({ label: "New project…" });
  await page.getByLabel("New project's name").fill("Garden fence");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  const file = page.getByRole("button", { name: "File it" });
  await file.click();
  await file.click({ force: true });

  await expect(page.getByLabel("First step")).toHaveValue("Call the plumber");
  expect(files).toBe(1);
  expect(
    (await listProjectsByRequest(page)).filter((project) => project.name === "Garden fence"),
  ).toHaveLength(1);
});

test("AC-004.4 Undo reopens the card with the new project and takes it away again", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Order the panels");

  await page.goto("/sort");
  await page.getByLabel("Project", { exact: true }).selectOption({ label: "New project…" });
  await page.getByLabel("New project's name").fill("Garden fence");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();

  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByLabel("Project", { exact: true })).toHaveValue("__new");
  await expect(page.getByLabel("New project's name")).toHaveValue("Garden fence");
  expect(
    (await listProjectsByRequest(page)).filter((project) => project.name === "Garden fence"),
  ).toHaveLength(0);
});

test("AC-004.4 Undo keeps a card-made project that something else joined", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  await catchByRequest(page, "Order the panels");

  await page.goto("/sort");
  await page.getByLabel("Project", { exact: true }).selectOption({ label: "New project…" });
  await page.getByLabel("New project's name").fill("Garden fence");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();

  const made = (await listProjectsByRequest(page)).find(
    (project) => project.name === "Garden fence",
  );
  if (!made) throw new Error("the card made no project");
  await addStepByRequest(page, made.id, "Bring the paint", computer.id);
  await use(page.getByRole("button", { name: "Undo" }));

  await expect(page.getByLabel("Project", { exact: true })).toHaveValue(made.id);
  expect((await getProjectByRequest(page, made.id)).tasks.map((item) => item.words)).toEqual([
    "Bring the paint",
  ]);
});

test("AC-004.4 on a phone File it stays in reach with a new project", async ({
  page,
  use,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  await catchByRequest(page, "Order the panels");
  await page.goto("/sort");
  await page.setViewportSize({ width: 390, height: 400 });

  await page.getByLabel("Project", { exact: true }).selectOption({ label: "New project…" });
  await expect(page.getByLabel("New project's name")).toBeVisible();
  const file = page.getByRole("button", { name: "File it" });
  await expect(file).toBeVisible();
  const box = await file.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(400);

  await page.getByLabel("New project's name").fill("Garden fence");
  await page.locator(".place-button", { hasText: "Computer" }).click();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  await use(file);
  await expect(page.getByText("All sorted")).toBeVisible();
});

test("AC-004.1 a new project says it is stuck on its own page, and stops when a step is added", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Garden fence");
  await page.goto(`/projects/${project.id}`);

  // On a desktop the list beside it says so too, so look at this page's own line.
  await expect(page.locator(".project-stuck")).toHaveText("Stuck: no next step");
  await use(page.getByRole("button", { name: "Add a step" }));
  await page.getByLabel("Step").fill("Order the panels");
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  await page.getByRole("radio", { name: place.name }).check({ force: true });
  await use(page.getByRole("button", { name: "Add step" }));

  await expect(page.getByText("Order the panels")).toBeVisible();
  await expect(page.locator(".project-stuck")).toHaveCount(0);
});

test("AC-004.9 Undo after another device moved the project to Later says it is hidden", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Garden fence");
  const places = await placesOn(page);
  const place = places[0];
  if (!place) throw new Error("the default places are missing");
  const step = await addStepByRequest(page, project.id, "Order the panels", place.id);

  await page.goto("/ready");
  const saved = page.waitForResponse((response) =>
    /\/done$/.test(new URL(response.url()).pathname),
  );
  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  await saved;

  // Another device moves the project to Later while the five seconds still run.
  await moveProjectByRequest(page, project.id, "active", "later");
  await use(page.getByRole("button", { name: "Undo" }));

  await expect(
    page.getByText(
      "It's in Garden fence, which is in Later, so it's hidden until you make that active.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Order the panels")).toHaveCount(0);
  expect((await getProjectByRequest(page, project.id)).tasks.map((task) => task.id)).toContain(
    step.id,
  );
});
