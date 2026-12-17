import { expect, test } from "./app-test.ts";
import { addStepByRequest, createProjectByRequest, placesOn, signUpByHand } from "./setup.ts";

// AC-011.2 and AC-011.3: a column on the left from 720 pixels, a bar at the bottom below that.

const onDesktop = (name: string) => name.startsWith("desktop");

test("AC-011.2 a desktop has the menu as a column, with the catch box across the content", async ({
  page,
  expectAccessible,
}, testInfo) => {
  if (!onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("Water the plants");
  await page.getByLabel("Catch a thought").press("Enter");
  await page.getByRole("link", { name: "Ready" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();

  const menu = page.getByRole("navigation", { name: "Main" });
  const links = menu.getByRole("link");
  await expect(menu.locator(".app-menu-word")).toHaveText([
    "Ready",
    "Unsorted",
    "Projects",
    "More",
  ]);
  await expect(menu.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();

  // A column: the same left edge, one under the other, along the left of the page.
  const boxes = await Promise.all((await links.all()).map((link) => link.boundingBox()));
  const [first, ...rest] = boxes;
  expect(first?.x).toBeLessThan(40);
  for (const [i, box] of rest.entries()) {
    expect(box?.x).toBe(first?.x);
    expect(box?.y).toBeGreaterThan((boxes[i]?.y ?? 0) + (boxes[i]?.height ?? 0) - 1);
  }

  // Each has an icon and its word, and Unsorted's count is a pill.
  for (const link of await links.all()) await expect(link.locator("svg")).toHaveCount(1);
  await expect(menu.locator(".count-pill")).toHaveText("1");

  // The current one is raised and bold, so it isn't marked by colour alone, and is announced.
  const current = menu.getByRole("link", { name: "Ready" });
  await expect(current).toHaveAttribute("aria-current", "page");
  expect(
    await current.evaluate((el) => Number(getComputedStyle(el).fontWeight)),
  ).toBeGreaterThanOrEqual(700);
  const background = (el: Element) => getComputedStyle(el).backgroundColor;
  expect(await current.evaluate(background)).not.toBe(
    await menu.getByRole("link", { name: "More" }).evaluate(background),
  );
  await expect(menu.getByRole("link", { name: "More" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );

  // The box is beside the menu, across the top of the content.
  const menuBox = await menu.boundingBox();
  const catchBox = await page.getByLabel("Catch a thought").boundingBox();
  const main = await page.locator("main").boundingBox();
  expect(catchBox?.x).toBeGreaterThanOrEqual((menuBox?.x ?? 0) + (menuBox?.width ?? 0));
  expect(catchBox?.y).toBeLessThan(main?.y ?? 0);
  expect(menuBox?.height).toBeGreaterThanOrEqual((page.viewportSize()?.height ?? 0) - 1);

  await expectAccessible();
});

test("AC-011.2 and AC-011.3 Unsorted shows its count only when something is waiting", async ({
  page,
}) => {
  await signUpByHand(page);
  const menu = page.getByRole("navigation", { name: "Main" });
  // Still called "Unsorted (0)" for a screen reader, with no badge for the eye.
  await expect(menu.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await expect(menu.locator(".count-pill")).toHaveCount(0);

  const box = page.getByLabel("Catch a thought");
  await box.fill("Water the plants");
  await box.press("Enter");
  await expect(menu.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  await expect(menu.locator(".count-pill")).toHaveText("1");
});

test("AC-011.2 and AC-011.3 the catch box has no resize grip", async ({ page }) => {
  await signUpByHand(page);
  await expect(page.getByLabel("Catch a thought")).toHaveCSS("resize", "none");
});

test("AC-011.2 Tab reaches the menu, then the catch box, then the screen", async ({
  page,
}, testInfo) => {
  if (!onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("Something to sort");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByRole("link", { name: "Start sorting" })).toBeVisible();
  // A fresh page, so Tab starts from the top and not from whatever was last used.
  await page.reload();
  await expect(page.getByRole("link", { name: "Start sorting" })).toBeVisible();

  const stops: string[] = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        const inMenu = el?.closest("nav")
          ? "menu"
          : el?.closest("header")
            ? "box"
            : el?.closest("main")
              ? "screen"
              : "other";
        return `${inMenu}:${el?.getAttribute("aria-label") ?? el?.textContent?.trim().slice(0, 20) ?? ""}`;
      }),
    );
  }
  const areas = stops.map((stop) => stop.split(":")[0]);
  // The light and dark switch is the last thing in the menu column (AC-011.10).
  expect(areas.slice(0, 5)).toEqual(["menu", "menu", "menu", "menu", "menu"]);
  expect(stops[4]).toBe("menu:Dark mode");
  expect(areas.slice(5, 7)).toEqual(["box", "box"]);
  expect(areas[7]).toBe("screen");
});

test("AC-011.2 and AC-011.3 the layout changes at 720 pixels", async ({ page }, testInfo) => {
  if (!onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  const menu = page.getByRole("navigation", { name: "Main" });

  await page.setViewportSize({ width: 720, height: 800 });
  expect((await menu.boundingBox())?.x).toBe(0);
  expect((await menu.boundingBox())?.width).toBeLessThan(300);

  await page.setViewportSize({ width: 719, height: 800 });
  const bar = await menu.boundingBox();
  expect(bar?.width).toBe(719);
  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBe(800);
});

test("AC-011.3 a phone has the menu as a bar fixed to the bottom, and the catch box at the top", async ({
  page,
  expectAccessible,
}, testInfo) => {
  if (onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("Water the plants");
  await page.getByLabel("Catch a thought").press("Enter");
  await page.getByRole("link", { name: "Ready" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();

  const menu = page.getByRole("navigation", { name: "Main" });
  const viewport = page.viewportSize();
  const bar = await menu.boundingBox();
  expect(await menu.evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
  expect(bar?.x).toBe(0);
  expect(bar?.width).toBe(viewport?.width);
  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBe(viewport?.height);

  // Four items, an icon above each word, each at least 44 by 44 and side by side.
  const links = menu.getByRole("link");
  await expect(links).toHaveCount(4);
  let right = 0;
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.x).toBeGreaterThanOrEqual(right - 1);
    right = (box?.x ?? 0) + (box?.width ?? 0);
    const icon = await link.locator("svg").boundingBox();
    const word = await link.locator(".app-menu-word").boundingBox();
    expect((icon?.y ?? 0) + (icon?.height ?? 0)).toBeLessThanOrEqual((word?.y ?? 0) + 1);
  }
  await expect(menu.locator(".count-pill")).toHaveText("1");

  // The box is at the top, and the screen keeps clear of the bar, so nothing hides under it.
  expect((await page.getByLabel("Catch a thought").boundingBox())?.y).toBeLessThan(120);
  const pad = await page
    .locator("main")
    .evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
  expect(pad).toBeGreaterThanOrEqual(bar?.height ?? 0);

  await expectAccessible();
});

test("AC-011.3 with the keyboard open the bar steps aside, and comes back after", async ({
  page,
}, testInfo) => {
  if (onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  const menu = page.getByRole("navigation", { name: "Main" });
  const box = page.getByLabel("Catch a thought");
  const viewport = page.viewportSize();

  // A focused box with no keyboard taking space (a hardware keyboard, say) covers nothing.
  await box.focus();
  await expect(menu).toBeVisible();

  // The window loses the part a keyboard covers.
  await page.setViewportSize({
    width: viewport?.width ?? 390,
    height: (viewport?.height ?? 800) - 350,
  });
  await expect(menu).toBeHidden();
  await expect(box).toBeFocused();

  // Going from one box to the next leaves the keyboard up, so the bar stays away.
  await page.evaluate(() => {
    const next = document.createElement("input");
    next.setAttribute("aria-label", "Another box");
    document.querySelector("header")?.append(next);
  });
  await page.getByLabel("Another box").focus();
  await expect(page.getByLabel("Another box")).toBeFocused();
  await expect(menu).toBeHidden();
  await box.focus();
  await expect(menu).toBeHidden();

  await page.setViewportSize({ width: viewport?.width ?? 390, height: viewport?.height ?? 800 });
  await box.blur();
  await expect(menu).toBeVisible();
});

test("AC-011.3 on a phone, the question after a project's last step sits above the bar", async ({
  page,
  use,
}, testInfo) => {
  if (onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  const [place] = await placesOn(page);
  if (!place) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Kitchen repair");
  await addStepByRequest(page, project.id, "Ring the plumber", place.id);
  await page.goto("/ready");
  await use(page.getByRole("checkbox", { name: "Tick Ring the plumber" }));
  const question = page.locator(".whats-next");
  await expect(question).toBeVisible({ timeout: 15_000 });

  const bar = await page.getByRole("navigation", { name: "Main" }).boundingBox();
  await expect
    .poll(async () => {
      const box = await question.boundingBox();
      return (box?.y ?? 0) + (box?.height ?? 0);
    })
    .toBeLessThanOrEqual((bar?.y ?? 0) + 0.5);
});

test("AC-011.3 on a phone, sorting fills the screen with no menu and no catch box", async ({
  page,
}, testInfo) => {
  if (onDesktop(testInfo.project.name)) return;
  await signUpByHand(page);
  await page.getByLabel("Catch a thought").fill("Needs sorting");
  await page.getByLabel("Catch a thought").press("Enter");
  await page.getByRole("link", { name: "Unsorted (1)" }).waitFor();
  await page.goto("/sort");
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByLabel("Catch a thought")).toBeHidden();
});
