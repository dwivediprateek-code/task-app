import { expect, test } from "./app-test.ts";
import { catchByRequest, placesOn, signUpByHand } from "./setup.ts";

async function twoLooseEnds(page: import("@playwright/test").Page) {
  await signUpByHand(page);
  const older = await catchByRequest(page, "Older thought");
  const newer = await catchByRequest(page, "Newer thought");
  await page.goto("/sort");
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  return { older, newer };
}

test("AC-002.1 the oldest comes first, filled in, with no place chosen", async ({
  page,
  hasTouch,
}) => {
  await twoLooseEnds(page);
  await expect(page.getByLabel("First step")).toHaveValue("Older thought");
  await expect(page.getByText("1 more after this")).toBeVisible();
  for (const place of ["Computer", "Calls", "Errands", "Home", "Anywhere"]) {
    await expect(page.getByRole("radio", { name: place })).not.toBeChecked();
  }

  if (hasTouch) {
    // On a phone the heading has focus, so the keyboard stays closed and the places show.
    await expect(page.getByRole("heading", { name: "Sort" })).toBeFocused();
  } else {
    // On a desktop the words are selected, so typing replaces them.
    const selection = await page.getByLabel("First step").evaluate((field) => {
      const box = field as HTMLTextAreaElement;
      return [box.selectionStart, box.selectionEnd, box.value.length];
    });
    expect(selection).toEqual([0, "Older thought".length, "Older thought".length]);
  }
});

test("AC-002.1 a letter typed straight after the box gets focus is kept", async ({ page }) => {
  await twoLooseEnds(page);
  const words = page.getByLabel("First step");
  await expect(words).toHaveValue("Older thought");

  // Focus and type the first letter before the next frame, as a fast typist does.
  await words.evaluate((field) => {
    const box = field as HTMLTextAreaElement;
    (document.activeElement as HTMLElement | null)?.blur();
    box.focus();
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setValue?.call(box, "a");
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.setSelectionRange(1, 1);
  });
  await page.waitForTimeout(100);
  await page.keyboard.type("bc");
  await expect(words).toHaveValue("abc");
});

test("AC-002.1 a place, File it, and the next card shows", async ({ page, use }) => {
  await twoLooseEnds(page);
  const words = page.getByLabel("First step");
  await words.fill("Call the plumber");
  await use(page.getByRole("radio", { name: "Calls" }));
  await expect(page.locator(".place-button[data-chosen='true']")).toHaveText(/Calls/);
  await use(page.getByRole("button", { name: "File it" }));

  await expect(page.getByLabel("First step")).toHaveValue("Newer thought");
  await page.goto("/ready");
  await expect(page.getByText("Call the plumber")).toBeVisible();
  await expect(page.getByText("Older thought")).toHaveCount(0);
});

test("AC-002.1 pressing File it twice files one task and leaves the next card alone", async ({
  page,
}) => {
  await twoLooseEnds(page);
  let filed = 0;
  await page.route("**/api/tasks/*/sort", async (route) => {
    filed += 1;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return route.continue();
  });
  await page.getByRole("radio", { name: "Computer" }).check({ force: true });
  const button = page.getByRole("button", { name: "File it" });
  await button.click();
  await button.click({ force: true });
  await expect(page.getByLabel("First step")).toHaveValue("Newer thought");
  expect(filed).toBe(1);
});

test("AC-002.2 a missing first step and place are said beside them, and focus moves", async ({
  page,
  use,
}) => {
  await twoLooseEnds(page);
  await page.getByLabel("First step").fill("");
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("Write the first step.")).toBeVisible();
  await expect(page.getByText("Choose a place.")).toBeVisible();
  await expect(page.getByLabel("First step")).toBeFocused();

  await page.getByLabel("First step").fill("Ready to file");
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("Choose a place.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Computer" })).toBeFocused();
});

test("AC-002.2 text over 500 is never cut, and the card says how much to remove", async ({
  page,
}) => {
  await twoLooseEnds(page);
  const long = "a".repeat(501);
  await page.getByLabel("First step").fill(long);
  await page.getByRole("radio", { name: "Computer" }).check({ force: true });
  await page.getByRole("button", { name: "File it" }).click();
  await expect(page.getByText("Shorten the first step by 1 character.")).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveValue(long);
});

test("AC-002.3 changed words are kept at the start of the note, and the old note follows", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const id = await catchByRequest(page, "Call the plumber", "about the kitchen leak");
  await page.goto("/sort");
  await expect(page.locator(".sort-original")).toHaveText("Call the plumber");
  await use(page.getByText("Note", { exact: true }));
  await expect(page.getByText("about the kitchen leak")).toBeVisible();

  await page.getByLabel("First step").fill("Call the gas fitter");
  await use(page.getByRole("radio", { name: "Home" }));
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();

  const task = await page.evaluate(async (id) => {
    const session = (await fetch("/api/session").then((answer) => answer.json())) as {
      account: { id: string };
    };
    const answer = await fetch(`/api/tasks/${id}`, {
      headers: { "taskapp-account": session.account.id },
    });
    return answer.json();
  }, id);
  expect(task.note).toBe("Call the plumber\n\nabout the kitchen leak");
  expect(task.words).toBe("Call the gas fitter");
});

test("AC-002.1 Start sorting on Unsorted, and the ending leads to Ready", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const places = await placesOn(page);
  expect(places).toHaveLength(5);
  await catchByRequest(page, "One loose end");
  await page.goto("/unsorted");
  await page.getByRole("link", { name: "Start sorting" }).click();
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  await expectAccessible();

  await page.getByLabel("First step").fill("One loose end");
  await page.getByRole("radio", { name: "Computer" }).check({ force: true });
  await page.getByRole("button", { name: "File it" }).click();
  await expect(page.getByText("All sorted")).toBeVisible();
  await page.getByRole("link", { name: "Go to Ready" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByText("One loose end")).toBeVisible();
});

test("AC-002.1 on a phone File it stays above the visible edge", async ({
  page,
  use,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await twoLooseEnds(page);
  await page.setViewportSize({ width: 390, height: 400 });

  const file = page.getByRole("button", { name: "File it" });
  await expect(file).toBeVisible();
  const box = await file.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(400);
  // The menu and the catching box are gone, so the card has the screen.
  await expect(page.getByRole("link", { name: /Unsorted/ })).not.toBeVisible();
  await expect(page.getByLabel("Catch a thought")).not.toBeVisible();

  await page.getByRole("radio", { name: "Computer" }).check({ force: true });
  await use(file);
  await expect(page.getByLabel("First step")).toHaveValue("Newer thought");
});

test("AC-002.6, AC-010.6 a failed load of loose ends waits for a connection", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.goto("/sort");
  await expect(page.getByText("Sorting needs a connection.")).toBeVisible();
  await expect(page.getByText("All sorted")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Go to Ready" })).toBeVisible();

  await context.unroute("**/api/**");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Sorting needs a connection.")).toHaveCount(0);
  await expect(page.getByText("All sorted")).toBeVisible();
});
