import { expect, test } from "./app-test.ts";
import { catchByRequest, fileByRequest, openSettings, placesOn, signUpByHand } from "./setup.ts";

test("AC-009.1 Settings order, places with colour names, adding, first free colour and 8 limit", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);

  // Exact section order: Places, Weekly reset, Time zone, Account, Keyboard shortcuts, Sign out.
  const headings = await page.locator("section.settings > h2").allTextContents();
  expect(headings).toEqual([
    "Places",
    "Weekly reset",
    "Time zone",
    "Account",
    "Keyboard shortcuts",
  ]);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  // Default places in order, each with its colour in words.
  const rows = page.locator(".place-row");
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0)).toContainText("Blue");
  await expect(rows.nth(0)).toContainText("Computer");
  await expect(rows.nth(1)).toContainText("Green");
  await expect(rows.nth(1)).toContainText("Calls");
  await expect(rows.nth(4)).toContainText("Lilac");
  await expect(rows.nth(4)).toContainText("Anywhere");
  await expectAccessible();

  // Add a place: defaults to Pink (first free colour), can change to Aqua before saving.
  await use(page.getByRole("button", { name: "Add a place" }));
  await expect(page.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "true");
  await use(page.getByRole("button", { name: "Aqua" }));
  await expect(page.getByRole("button", { name: "Aqua" })).toHaveAttribute("aria-pressed", "true");
  await expectAccessible();

  await page.getByLabel("Name").fill("  Office  ");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(5)).toContainText("Aqua");
  await expect(rows.nth(5)).toContainText("Office");

  // Add two more to reach 8: next free colour is Pink, then Sand.
  await use(page.getByRole("button", { name: "Add a place" }));
  await expect(page.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Name").fill("Studio");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(rows).toHaveCount(7);

  await use(page.getByRole("button", { name: "Add a place" }));
  await expect(page.getByRole("button", { name: "Sand" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Name").fill("Garden");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(rows).toHaveCount(8);

  // At 8 places, "Add a place" is replaced by "8 places is the most."
  await expect(page.getByRole("button", { name: "Add a place" })).toHaveCount(0);
  await expect(page.getByText("8 places is the most.")).toBeVisible();
  await expectAccessible();
});

test("AC-009.2 and AC-009.12 rename by button and Enter, Escape and Cancel, errors keep text, Ready/Sort/Task follow", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const initialPlaces = await placesOn(page);
  const computer = initialPlaces[0];
  if (!computer) throw new Error("missing Computer place");
  const task = await fileByRequest(page, { original: "Write report", placeId: computer.id });
  await catchByRequest(page, "A loose end");

  await openSettings(page);

  // Open Computer's row.
  await use(page.getByRole("button", { name: "Edit Computer" }));
  const nameBox = page.getByLabel("Name");
  await expectAccessible();

  // Empty name refused beside the box, keeping what was typed.
  await nameBox.fill("   ");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("Give the place a name.")).toBeVisible();
  await expect(nameBox).toHaveValue("   ");

  // Too long (> 20 chars) refused, keeping text.
  const tooLong = "abcdefghijklmnopqrstu";
  await nameBox.fill(tooLong);
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("Use 20 characters or fewer.")).toBeVisible();
  await expect(nameBox).toHaveValue(tooLong);

  // Duplicate name ignoring case refused, keeping text.
  await nameBox.fill("calls");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("You already have a place called Calls.")).toBeVisible();
  await expect(nameBox).toHaveValue("calls");

  // Cancel leaves the name as it was.
  await use(page.getByRole("button", { name: "Cancel" }));
  await expect(page.locator(".place-row").first()).toContainText("Computer");

  // Escape leaves the name as it was.
  await use(page.getByRole("button", { name: "Edit Computer" }));
  await page.getByLabel("Name").fill("Temporary");
  await page.getByLabel("Name").press("Escape");
  await expect(page.locator(".place-row").first()).toContainText("Computer");

  // Rename by Save button, with failed save then Try again (AC-009.12).
  await use(page.getByRole("button", { name: "Edit Computer" }));
  await page.getByLabel("Name").fill("  Laptop  ");
  await page.route(`**/api/places/${computer.id}`, (route) => {
    if (route.request().method() === "PATCH") return route.abort();
    return route.continue();
  });
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("Not saved. Try again.")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("  Laptop  ");

  await page.unroute(`**/api/places/${computer.id}`);
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.locator(".place-row").first()).toContainText("Laptop");

  // Rename again by pressing Enter.
  await use(page.getByRole("button", { name: "Edit Laptop" }));
  await page.getByLabel("Name").fill("Desk");
  await page.getByLabel("Name").press("Enter");
  await expect(page.locator(".place-row").first()).toContainText("Desk");

  // Ready, Sort card, and Task page show "Desk" and keep the task with it.
  await page.goto("/ready");
  await expect(page.getByText("Desk")).toBeVisible();
  await expect(page.getByText("Write report")).toBeVisible();

  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByRole("radio", { name: "Desk" })).toBeChecked();

  await page.goto("/unsorted");
  await use(page.getByRole("link", { name: "Start sorting" }));
  await expect(page.locator(".place-button", { hasText: "Desk" })).toBeVisible();
});

test("AC-009.3 recolour to a free colour, swap with another place, and each button names its place", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);

  await use(page.getByRole("button", { name: "Edit Computer" }));
  await expect(page.getByRole("button", { name: "Blue (Computer)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: "Green (Calls)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pink" })).toBeVisible();
  await expectAccessible();

  // Choose a free colour -> takes it straight away.
  await use(page.getByRole("button", { name: "Pink" }));
  await expect(page.locator(".place-row").nth(0)).toContainText("Pink");
  await expect(page.getByRole("button", { name: "Pink (Computer)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Choose a colour another place has (Green -> Calls) -> swaps and says so.
  await use(page.getByRole("button", { name: "Green (Calls)" }));
  await expect(page.getByText("Calls is now pink.")).toBeVisible();
  await expect(page.locator(".place-row").nth(0)).toContainText("Green");
  await expect(page.locator(".place-row").nth(1)).toContainText("Pink");
  await expectAccessible();
});
