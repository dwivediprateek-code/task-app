import { expect, test } from "./app-test.ts";
import { catchByRequest, moveByRequest, placesOn, signUpByHand } from "./setup.ts";

test("AC-003.9 More shows the four lists with counts, and marks itself", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await use(page.getByRole("link", { name: "More" }));
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  await expect(page.getByRole("link", { name: "With others 0" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Later 0" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Done 0" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Trash 0" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Weekly reset" })).toBeVisible();
  await expect(page.getByRole("link", { name: "More" })).toHaveAttribute("aria-current", "page");
  await expectAccessible();
});

test("Settings lives in More, so the menu keeps Ready, Unsorted, Projects and More", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link")).toHaveCount(4);
  await expect(menu.getByRole("link", { name: "Settings" })).toHaveCount(0);

  await use(menu.getByRole("link", { name: "More" }));
  await use(page.getByRole("link", { name: "Settings" }));
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "More" })).toHaveAttribute("aria-current", "page");
  await expectAccessible();
});

test("AC-003.9 counts match the lists", async ({ page, use }) => {
  await signUpByHand(page);

  const withSomeone = await catchByRequest(page, "With someone");
  await moveByRequest(page, withSomeone, "with_others", { withWhom: "Sam" });
  const later = await catchByRequest(page, "For later");
  await moveByRequest(page, later, "later");
  const done = await catchByRequest(page, "Already done");
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  await moveByRequest(page, done, "done", { placeId: computer.id });
  const trash = await catchByRequest(page, "Throw away");
  await moveByRequest(page, trash, "trashed");

  await use(page.getByRole("link", { name: "More" }));
  await expect(page.getByRole("link", { name: "With others 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Later 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Done 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Trash 1" })).toBeVisible();
});

test("AC-003.9 a failed count says so, keeps the links and offers Try again", async ({ page }) => {
  await signUpByHand(page);
  await page.route("**/api/tasks/counts", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await page.goto("/more");
  await expect(page.getByText("Couldn't load the counts.")).toBeVisible();
  await expect(page.getByRole("link", { name: "With others —" })).toBeVisible();
  await page.unroute("**/api/tasks/counts");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: "With others 0" })).toBeVisible();
});

test("AC-003.9 the list you came from is marked, and Back returns there", async ({ page, use }) => {
  await signUpByHand(page);
  await page.goto("/with-others");
  await use(page.getByRole("link", { name: "More" }));
  await expect(page.getByRole("link", { name: /^With others/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("link", { name: /^Later/ })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goBack();
  await expect(page.getByRole("heading", { name: "With others" })).toBeVisible();
});

test("the lists stay where they are when the counts arrive", async ({ page }) => {
  await signUpByHand(page);
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/tasks/counts", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/more");
  const settings = page.getByRole("link", { name: "Settings" });
  await expect(page.getByRole("link", { name: "With others —" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Loading counts…" })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  const before = await settings.boundingBox();

  release();
  await expect(page.getByRole("link", { name: "With others 0" })).toBeVisible();
  expect((await settings.boundingBox())?.y).toBe(before?.y);
});

test("AC-011.2 More is the current menu item on every screen that lives under it", async ({
  page,
}) => {
  await signUpByHand(page);
  const menu = page.getByRole("navigation", { name: "Main" });
  const more = menu.getByRole("link", { name: "More" });
  const paths = [
    "/more",
    "/with-others",
    "/later",
    "/coming-back",
    "/done",
    "/trash",
    "/settings",
    "/reset",
  ];
  for (const path of paths) {
    await page.goto(path);
    await expect(more, path).toHaveAttribute("aria-current", "page");
    await expect(menu.locator("[aria-current]"), path).toHaveCount(1);
  }

  await page.goto("/ready");
  await expect(more).not.toHaveAttribute("aria-current", "page");
});
