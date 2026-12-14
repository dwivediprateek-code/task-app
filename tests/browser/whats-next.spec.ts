import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  createProjectByRequest,
  getProjectByRequest,
  listProjectsByRequest,
  moveByRequest,
  placesOn,
  signUpByHand,
} from "./setup.ts";

async function projectWithStep(page: import("@playwright/test").Page, name: string, words: string) {
  const project = await createProjectByRequest(page, name);
  const places = await placesOn(page);
  const place = places[0];
  if (!place) throw new Error("the default places are missing");
  const step = await addStepByRequest(page, project.id, words, place.id);
  return { project, step, place };
}

async function openReady(page: import("@playwright/test").Page) {
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
}

async function openReadyWithClock(page: import("@playwright/test").Page) {
  await openReady(page);
  await page.clock.install();
}

async function settle(page: import("@playwright/test").Page) {
  await page.clock.fastForward(5_000);
}

test("AC-004.6 a step added to the question joins the project", async ({
  page,
  use,
  expectAccessible,
}, testInfo) => {
  await signUpByHand(page);
  const { project, step, place } = await projectWithStep(page, "Garden fence", "Order the panels");
  // No fake clock here: the accessibility check needs the browser's own timers.
  await openReady(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));

  const question = page.getByRole("heading", { name: "What's next for Garden fence?" });
  await expect(question).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("Step")).toBeVisible();
  await expect(page.getByRole("radio", { name: place.name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Project finished" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Not now" })).toBeVisible();
  // Firefox's content process segfaults inside axe on this state, so it is checked where it can be.
  if (!testInfo.project.name.includes("firefox")) await expectAccessible();

  await expect(page.locator(".whats-next")).toHaveAttribute("data-armed", "true");
  await page.getByLabel("Step").fill("Order the paint");
  await page.getByRole("radio", { name: place.name }).check({ force: true });
  await use(page.getByRole("button", { name: "Add step" }));

  await expect(question).toHaveCount(0);
  await expect(page.getByText("Order the paint")).toBeVisible();
  expect((await getProjectByRequest(page, project.id)).tasks.map((task) => task.words)).toContain(
    "Order the paint",
  );
});

test("AC-004.6 Not now leaves the project stuck and asks nothing more", async ({ page, use }) => {
  await signUpByHand(page);
  const { project, step } = await projectWithStep(page, "Garden fence", "Order the panels");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  await settle(page);
  await page.clock.fastForward(500);

  await use(page.getByRole("button", { name: "Not now" }));
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
  expect((await listProjectsByRequest(page)).map((item) => item.id)).toContain(project.id);
});

test("AC-004.6 Project finished finishes a project with nothing left open", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const { project, step } = await projectWithStep(page, "Garden fence", "Order the panels");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  await settle(page);
  await page.clock.fastForward(500);

  await use(page.getByRole("button", { name: "Project finished" }));
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
  expect((await listProjectsByRequest(page)).map((item) => item.id)).not.toContain(project.id);
});

test("AC-004.6 Project finished asks what to do with a task in Later", async ({ page, use }) => {
  await signUpByHand(page);
  const { project, step } = await projectWithStep(page, "Garden fence", "Order the panels");
  const later = await addStepByRequest(page, project.id, "Paint the fence", step.placeId);
  await moveByRequest(page, later.id, "later");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  await settle(page);
  await page.clock.fastForward(500);

  await use(page.getByRole("button", { name: "Project finished" }));
  const dialog = page.getByRole("dialog", { name: "Finish this project?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("1 task is still open.")).toBeVisible();
  await use(dialog.getByRole("button", { name: "Keep them without a project" }));

  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
  expect((await listProjectsByRequest(page)).map((item) => item.id)).not.toContain(project.id);
});

test("AC-004.6 two stuck projects are asked about one at a time", async ({ page, use }) => {
  await signUpByHand(page);
  const alpha = await projectWithStep(page, "Alpha project", "Alpha step");
  const beta = await projectWithStep(page, "Beta project", "Beta step");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${alpha.step.words}` }));
  await use(page.getByRole("checkbox", { name: `Tick ${beta.step.words}` }));
  await settle(page);
  await page.clock.fastForward(500);

  const shown = page.getByRole("heading", { name: /What's next for (Alpha|Beta) project\?/ });
  await expect(shown).toBeVisible();
  const first = (await shown.textContent()) ?? "";
  const otherName = first.includes("Alpha") ? "Beta project" : "Alpha project";
  const other = page.getByRole("heading", { name: `What's next for ${otherName}?` });
  await expect(other).toHaveCount(0);

  await use(page.getByRole("button", { name: "Not now" }));
  await expect(other).toBeVisible();
  await page.clock.fastForward(500);
  await use(page.getByRole("button", { name: "Not now" }));
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
});

test("AC-004.6 a project that is already moving again isn't asked about", async ({ page, use }) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Garden fence");
  const places = await placesOn(page);
  const place = places[0];
  if (!place) throw new Error("the default places are missing");
  const first = await addStepByRequest(page, project.id, "Order the panels", place.id);
  await addStepByRequest(page, project.id, "Order the paint", place.id);
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${first.words}` }));
  await settle(page);
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
});

test("AC-004.6 leaving Ready before the Undo goes never asks", async ({ page, use }) => {
  await signUpByHand(page);
  const { step } = await projectWithStep(page, "Garden fence", "Order the panels");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  await page.getByRole("link", { name: /Unsorted/ }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await settle(page);

  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
});

test("AC-004.6 typing elsewhere waits, then the question appears", async ({ page, use }) => {
  await signUpByHand(page);
  const { step } = await projectWithStep(page, "Garden fence", "Order the panels");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  const catchBox = page.getByLabel("Catch a thought");
  await catchBox.click();
  await catchBox.pressSequentially("Buy milk");
  await settle(page);

  const question = page.getByRole("heading", { name: "What's next for Garden fence?" });
  await expect(question).not.toBeVisible();

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(question).toBeVisible();
});

test("AC-004.6 the question doesn't take focus", async ({ page, use }) => {
  await signUpByHand(page);
  const { step } = await projectWithStep(page, "Garden fence", "Order the panels");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  await settle(page);

  await expect(page.getByRole("heading", { name: "What's next for Garden fence?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeFocused();
  const focusInside = await page
    .locator(".whats-next")
    .evaluate((box) => box.contains(document.activeElement));
  expect(focusInside).toBe(false);
});

test("AC-004.6 the question ignores presses for its first half second", async ({ page, use }) => {
  await signUpByHand(page);
  const { step } = await projectWithStep(page, "Garden fence", "Order the panels");
  await openReadyWithClock(page);

  await use(page.getByRole("checkbox", { name: `Tick ${step.words}` }));
  await settle(page);

  const panel = page.locator(".whats-next");
  await expect(panel).toHaveAttribute("data-armed", "false");
  await expect(panel).toHaveCSS("pointer-events", "none");

  await page.clock.fastForward(500);
  await expect(panel).toHaveAttribute("data-armed", "true");
  await expect(panel).toHaveCSS("pointer-events", "auto");

  await use(page.getByRole("button", { name: "Not now" }));
  await expect(page.getByRole("heading", { name: /What's next for/ })).toHaveCount(0);
});
