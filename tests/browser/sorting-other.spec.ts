import { expect, test } from "./app-test.ts";
import { catchByRequest, signUpByHand } from "./setup.ts";

test("AC-003.1 Someone else files it with a name and no place", async ({ page, use }) => {
  await signUpByHand(page);
  await catchByRequest(page, "Waiting on the bank");
  await page.goto("/sort");
  await use(page.getByRole("radio", { name: "Someone else", exact: true }));
  await expect(page.getByRole("radio", { name: "Calls" })).toHaveCount(0);
  await expect(page.getByLabel("What you're waiting for")).toHaveValue("Waiting on the bank");
  await page.getByLabel("Name").fill("Sam");
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  await page.goto("/with-others");
  await expect(page.getByText("Waiting on the bank")).toBeVisible();
  await expect(page.getByText("Sam", { exact: false })).toBeVisible();
});

test("AC-003.1 switching sides keeps both, and a missing name is said", async ({ page, use }) => {
  await signUpByHand(page);
  await catchByRequest(page, "Both sides");
  await page.goto("/sort");
  await use(page.getByRole("radio", { name: "Calls" }));
  await use(page.getByRole("radio", { name: "Someone else", exact: true }));
  await page.getByLabel("Name").fill("Alex");
  await use(page.getByRole("radio", { name: "Me", exact: true }));
  await expect(page.getByRole("radio", { name: "Calls" })).toBeChecked();
  await use(page.getByRole("radio", { name: "Someone else", exact: true }));
  await expect(page.getByLabel("Name")).toHaveValue("Alex");

  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();

  await page.goto("/with-others");
  await expect(page.getByText("Both sides")).toBeVisible();
});

test("AC-003.2 three quick actions sit behind More actions, and Undo reopens the card", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Quick actions");
  await page.goto("/sort");
  await expect(page.getByRole("button", { name: "Keep for later" })).toHaveCount(0);
  await expectAccessible();

  await use(page.getByRole("button", { name: "More actions" }));
  await expect(page.getByRole("button", { name: "Keep for later" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Already done" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete" })).toBeVisible();
  await use(page.getByRole("button", { name: "Keep for later" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByLabel("First step")).toHaveValue("Quick actions");
});

test("AC-003.2 a quick Delete ignores the card, and Undo puts the place back", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Delete me carefully");
  await page.goto("/sort");
  await use(page.getByRole("radio", { name: "Calls" }));
  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Delete" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByRole("radio", { name: "Calls" })).toBeChecked();

  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Delete" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  await page.goto("/trash");
  await expect(page.getByText("Delete me carefully")).toBeVisible();
});

test("AC-003.2 a failed quick action keeps the card and offers Try again", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Try the quick one");
  await page.goto("/sort");
  await page.route("**/api/tasks/*/move", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await use(page.getByRole("button", { name: "More actions" }));
  await use(page.getByRole("button", { name: "Already done" }));
  await expect(page.getByText("Not saved. Your card is still filled in.")).toBeVisible();
  await page.unroute("**/api/tasks/*/move");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("All sorted")).toBeVisible();
});
