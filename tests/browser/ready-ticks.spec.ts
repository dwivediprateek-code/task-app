import { expect, test } from "./app-test.ts";
import { fileByRequest, placesOn, signUpByHand } from "./setup.ts";

async function readyWithTwo(page: import("@playwright/test").Page) {
  await signUpByHand(page);
  const places = await placesOn(page);
  const computer = places[0];
  if (!computer) throw new Error("the default places are missing");
  await fileByRequest(page, { original: "First ready task", placeId: computer.id });
  await fileByRequest(page, { original: "Second ready task", placeId: computer.id });
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  return computer;
}

test("AC-002.9 a tick is saved at once, struck through for 5 seconds, then goes", async ({
  page,
  use,
  expectAccessible,
}, testInfo) => {
  await readyWithTwo(page);
  await page.clock.install();

  const first = page.getByRole("checkbox", { name: "Tick First ready task" });
  await use(first);
  const row = page.locator("[data-ready-task]").filter({ hasText: "First ready task" });
  await expect(row).toHaveClass(/ready-task-done/);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  const heading = testInfo.project.name.startsWith("phone")
    ? page.locator(".ready-band-button")
    : page.locator(".ready-place-heading");
  await expect(heading).toHaveText(/Computer\s*1/);
  await expectAccessible();

  await page.clock.fastForward(5_000);
  await expect(row).toHaveCount(0);
  await expect(heading).toHaveText(/Computer\s*1/);
});

test("AC-002.9 undo puts it back where it was", async ({ page, use }) => {
  await readyWithTwo(page);
  const first = page.getByRole("checkbox", { name: "Tick First ready task" });
  const saved = page.waitForResponse((response) =>
    /\/done$/.test(new URL(response.url()).pathname),
  );
  await use(first);
  await saved;
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByRole("checkbox", { name: "Tick First ready task" })).toBeVisible();
  await expect(page.getByText("First ready task")).toBeVisible();
  await page.reload();
  await expect(page.getByText("First ready task")).toBeVisible();
});

test("AC-002.9 several ticks each have their own five seconds", async ({ page, use }) => {
  await readyWithTwo(page);
  await page.clock.install();
  await use(page.getByRole("checkbox", { name: "Tick First ready task" }));
  await page.clock.fastForward(2_000);
  await use(page.getByRole("checkbox", { name: "Tick Second ready task" }));

  await page.clock.fastForward(3_000);
  await expect(page.getByText("First ready task")).toHaveCount(0);
  await expect(page.getByText("Second ready task")).toBeVisible();
  await page.clock.fastForward(2_000);
  await expect(page.getByText("Second ready task")).toHaveCount(0);
});

test("AC-002.9 the five seconds wait while Undo has focus", async ({ page, use }) => {
  await readyWithTwo(page);
  await page.clock.install();
  const saved = page.waitForResponse((response) =>
    /\/done$/.test(new URL(response.url()).pathname),
  );
  await use(page.getByRole("checkbox", { name: "Tick First ready task" }));
  await saved;
  const undo = page.getByRole("button", { name: "Undo" });
  await undo.focus();
  await page.clock.fastForward(20_000);
  await expect(page.getByText("First ready task")).toBeVisible();

  await page.getByRole("heading", { name: "Ready" }).focus();
  await page.clock.fastForward(1_000);
  await expect(page.getByText("First ready task")).toHaveCount(0);
});

test("AC-002.9 leaving Ready ends the chance to undo, and the last task keeps its place until it goes", async ({
  page,
  use,
}, testInfo) => {
  await signUpByHand(page);
  const places = await placesOn(page);
  const home = places[3];
  if (!home) throw new Error("the default places are missing");
  await fileByRequest(page, { original: "Only in Home", placeId: home.id });
  await page.goto("/ready");
  await expect(page.getByRole("checkbox", { name: "Tick Only in Home" })).toBeVisible();
  await page.clock.install();
  await use(page.getByRole("checkbox", { name: "Tick Only in Home" }));

  // The place stays while its last task is still there, with a count of none.
  const heading = testInfo.project.name.startsWith("phone")
    ? page.locator(".ready-band-button")
    : page.locator(".ready-place-heading");
  await expect(heading).toHaveText(/Home\s*0/);
  await page.getByRole("link", { name: /Unsorted/ }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await page.clock.fastForward(6_000);
  await page.getByRole("link", { name: "Ready" }).click();
  await expect(page.getByText("Only in Home")).toHaveCount(0);
  await expect(page.getByText("Nothing is ready")).toBeVisible();
});

test("AC-002.9 a failed tick says so and offers Try again", async ({ page, use }) => {
  await readyWithTwo(page);
  await page.route("**/api/tasks/*/done", (route) => route.abort());
  await use(page.getByRole("checkbox", { name: "Tick First ready task" }));
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  // A failed tick returns to how it was: not struck through, and unticked.
  await expect(
    page.locator("[data-ready-task]").filter({ hasText: "First ready task" }),
  ).not.toHaveClass(/ready-task-done/);
  await expect(page.getByRole("checkbox", { name: "Tick First ready task" })).not.toBeChecked();

  await page.unroute("**/api/tasks/*/done");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("Not saved", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
});

test("AC-002.9 a failed undo stays struck through with Try again", async ({ page, use }) => {
  await readyWithTwo(page);
  const saved = page.waitForResponse((response) =>
    /\/done$/.test(new URL(response.url()).pathname),
  );
  await use(page.getByRole("checkbox", { name: "Tick First ready task" }));
  await saved;
  await page.route("**/api/tasks/*/undo-done", (route) => route.abort());
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByText("Not saved", { exact: true })).toBeVisible();
  await expect(
    page.locator("[data-ready-task]").filter({ hasText: "First ready task" }),
  ).toHaveClass(/ready-task-done/);

  await page.unroute("**/api/tasks/*/undo-done");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByRole("checkbox", { name: "Tick First ready task" })).toBeVisible();
});

test("AC-002.9 focus moves to the next task when the one it was on goes", async ({
  page,
  use,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await readyWithTwo(page);
  await page.clock.install();
  await use(page.getByRole("checkbox", { name: "Tick First ready task" }));
  await page.clock.fastForward(5_100);
  await expect(page.getByRole("checkbox", { name: "Tick Second ready task" })).toBeFocused();
});
