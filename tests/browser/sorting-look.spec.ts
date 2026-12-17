import { expect, test } from "./app-test.ts";
import { catchByRequest, signUpByHand } from "./setup.ts";

async function threeLooseEnds(page: import("@playwright/test").Page) {
  await signUpByHand(page);
  await catchByRequest(page, "Sort out travel insurance before Japan");
  await catchByRequest(page, "Ring the dentist");
  await catchByRequest(page, "Read the lease");
  await page.goto("/sort");
  await expect(page.getByText("2 more after this")).toBeVisible();
}

test("AC-011.5 a thin progress bar sits beside the words, and moves on with each card", async ({
  page,
  use,
}) => {
  await threeLooseEnds(page);
  const track = page.locator(".sort-progress-track");
  const share = () =>
    track.evaluate((element) => {
      const fill = element.firstElementChild as HTMLElement;
      return Math.round((fill.getBoundingClientRect().width / element.clientWidth) * 100);
    });
  await expect.poll(share).toBe(33);
  // The words say it, so the bar is only for the eye.
  await expect(track).toHaveAttribute("aria-hidden", "true");

  const bar = await track.boundingBox();
  const words = await page.getByText("2 more after this").boundingBox();
  if (!bar || !words) throw new Error("the bar or its words aren't drawn");
  expect(bar.height).toBeLessThanOrEqual(6);
  expect(bar.x + bar.width).toBeLessThanOrEqual(words.x);
  expect(Math.abs(bar.y + bar.height / 2 - (words.y + words.height / 2))).toBeLessThan(3);

  await use(page.getByRole("radio", { name: "Calls" }));
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByLabel("First step")).toHaveValue("Ring the dentist");
  await expect.poll(share).toBe(67);
});

test("AC-011.5 Who is a two-part switch", async ({ page, use }) => {
  await threeLooseEnds(page);
  const me = page.locator(".segmented-option", { hasText: /^Me$/ });
  const other = page.locator(".segmented-option", { hasText: "Someone else" });
  const a = await me.boundingBox();
  const b = await other.boundingBox();
  if (!a || !b) throw new Error("the two parts aren't drawn");
  expect(Math.round(a.y)).toBe(Math.round(b.y));
  expect(Math.abs(a.width - b.width)).toBeLessThan(1.5);
  await expect(me).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(other).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  await use(page.getByRole("radio", { name: "Someone else", exact: true }));
  await expect(other).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(me).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("AC-011.5 the chosen place keeps its full colour, with an ink ring and a tick", async ({
  page,
  use,
  expectAccessible,
}) => {
  await threeLooseEnds(page);
  await use(page.getByRole("radio", { name: "Computer" }));
  await expect(page.getByRole("radio", { name: "Computer" })).toBeChecked();
  const tile = page.locator(".place-button", { hasText: "Computer" });
  await expect(tile).toHaveCSS("background-color", "rgb(154, 187, 224)");
  await expect(tile).toHaveCSS("box-shadow", /rgb\(27, 41, 56\).*inset/);
  await expect(tile.locator(".place-tick")).toBeVisible();
  await expect(page.locator(".place-tick")).toHaveCount(1);
  await expectAccessible();
});

test("AC-011.5 on a phone the buttons are a bar at the bottom of the screen, File it widest", async ({
  page,
  hasTouch,
}) => {
  if (!hasTouch) return;
  await threeLooseEnds(page);
  const screen = page.viewportSize();
  if (!screen) throw new Error("no screen size");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const bar = page.locator(".sort-actions");
    await expect
      .poll(async () => {
        const box = await bar.boundingBox();
        return Math.round((box?.y ?? 0) + (box?.height ?? 0));
      })
      .toBe(700);
    const file = await page.getByRole("button", { name: "File it" }).boundingBox();
    const skip = await page.getByRole("button", { name: "Skip", exact: true }).boundingBox();
    const more = await page.getByRole("button", { name: "More actions" }).boundingBox();
    if (!file || !skip || !more) throw new Error("a button isn't drawn");
    expect(file.width).toBeGreaterThan(skip.width);
    expect(file.width).toBeGreaterThan(more.width);
    expect(skip.x).toBeLessThan(more.x);
    expect(more.x).toBeLessThan(file.x);
    expect(file.x + file.width).toBeLessThanOrEqual(width);
    expect(new Set([file, skip, more].map((box) => Math.round(box.y))).size).toBe(1);
  }
});

test("AC-011.5 on a desktop the card is one narrow column with the bar under it", async ({
  page,
  hasTouch,
}) => {
  if (hasTouch) return;
  await page.setViewportSize({ width: 1280, height: 800 });
  await threeLooseEnds(page);
  const card = await page.locator(".sort-card").boundingBox();
  const field = await page.getByLabel("First step").boundingBox();
  const body = await page.locator(".sort-body").boundingBox();
  const bar = await page.locator(".sort-actions").boundingBox();
  if (!card || !field || !body || !bar) throw new Error("the card isn't drawn");
  expect(card.width).toBeLessThanOrEqual(448);
  expect(field.width).toBeGreaterThanOrEqual(340);
  expect(field.width).toBeLessThanOrEqual(416);
  expect(bar.y).toBeGreaterThanOrEqual(body.y + body.height);
  expect(Math.abs(bar.x - body.x)).toBeLessThan(2);
  expect(bar.y + bar.height).toBeLessThanOrEqual(card.y + card.height);
  // An ordinary card fits a laptop window, so File it needs no scrolling to find.
  await expect(page.getByRole("button", { name: "File it" })).toBeInViewport({ ratio: 1 });
});

test("AC-011.5 a missing field is said in ink on coral", async ({ page, use }) => {
  await threeLooseEnds(page);
  await page.getByLabel("First step").fill("");
  await use(page.getByRole("button", { name: "File it" }));
  for (const words of ["Write the first step.", "Choose a place."]) {
    const said = page.getByText(words);
    await expect(said).toHaveCSS("background-color", "rgb(240, 143, 120)");
    await expect(said).toHaveCSS("color", "rgb(27, 41, 56)");
  }
});

test("AC-011.5 a save that fails is said in ink on coral, with Try again", async ({
  page,
  use,
}) => {
  await threeLooseEnds(page);
  await page.route("**/api/tasks/*/sort", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await use(page.getByRole("radio", { name: "Calls" }));
  await use(page.getByRole("button", { name: "File it" }));
  const problem = page.locator(".sort-problem");
  await expect(problem).toContainText("Not saved. Your card is still filled in.");
  await expect(problem).toHaveCSS("background-color", "rgb(240, 143, 120)");
  await expect(problem).toHaveCSS("color", "rgb(27, 41, 56)");
  await expect(problem.getByRole("button", { name: "Try again" })).toBeVisible();
});
