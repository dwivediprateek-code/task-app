import { uuidv7 } from "uuidv7";
import { expect, test } from "./app-test.ts";
import { aFreshEmail, catchByRequest, placesOn, signUpByHand } from "./setup.ts";

async function fileFirst(
  page: import("@playwright/test").Page,
  original: string,
  place = "Computer",
) {
  await page.goto("/sort");
  await page.getByLabel("First step").fill(original);
  await page.getByRole("radio", { name: place }).check({ force: true });
  await page.getByRole("button", { name: "File it" }).click();
}

async function accountIdOn(page: import("@playwright/test").Page): Promise<string> {
  const session = (await page.evaluate(() =>
    fetch("/api/session").then((answer) => answer.json()),
  )) as { account: { id: string } };
  return session.account.id;
}

test("AC-002.5 Undo reopens the card with the first step and place I had filled in", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "First thought");
  await catchByRequest(page, "Second thought");
  await fileFirst(page, "Call the plumber", "Calls");
  await expect(page.getByLabel("First step")).toHaveValue("Second thought");

  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByLabel("First step")).toHaveValue("Call the plumber");
  await expect(page.getByRole("radio", { name: "Calls" })).toBeChecked();
  await expect(page.getByText("Second thought")).toHaveCount(0);
});

test("AC-002.5 Undo on the ending after the last card", async ({ page, use }) => {
  await signUpByHand(page);
  await catchByRequest(page, "Only thought");
  await fileFirst(page, "Only thought", "Home");
  await expect(page.getByText("All sorted")).toBeVisible();
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByLabel("First step")).toHaveValue("Only thought");
  await expect(page.getByRole("radio", { name: "Home" })).toBeChecked();
});

test("AC-002.5 Undo with a changed card asks first", async ({ page, use }) => {
  await signUpByHand(page);
  await catchByRequest(page, "First thought");
  await catchByRequest(page, "Second thought");
  await fileFirst(page, "First thought");
  await expect(page.getByLabel("First step")).toHaveValue("Second thought");
  await page.getByLabel("First step").fill("Changed the next card");
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await use(page.getByRole("button", { name: "Keep editing" }));
  await expect(page.getByLabel("First step")).toHaveValue("Changed the next card");

  await use(page.getByRole("button", { name: "Undo" }));
  await use(page.getByRole("button", { name: "Discard" }));
  await expect(page.getByLabel("First step")).toHaveValue("First thought");
});

test("AC-002.5 a task ticked on another device makes Undo say so and do nothing", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const id = await catchByRequest(page, "Will be ticked");
  await fileFirst(page, "Will be ticked");
  await expect(page.getByText("All sorted")).toBeVisible();

  const accountId = await accountIdOn(page);
  const changeId = uuidv7();
  await page.evaluate(
    async ({ id, changeId, accountId }) => {
      await fetch(`/api/tasks/${id}/done`, {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ changeId }),
      });
    },
    { id, changeId, accountId },
  );
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(
    page.getByText("That thought changed on another device, so undo did nothing."),
  ).toBeVisible();
});

test("AC-002.6 a failed save keeps the card and Try again files it once", async ({ page, use }) => {
  await signUpByHand(page);
  await catchByRequest(page, "Keep me filled");
  await page.goto("/sort");
  await page.getByLabel("First step").fill("Changed words");
  await page.getByRole("radio", { name: "Calls" }).check({ force: true });
  await page.route("**/api/tasks/*/sort", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("Not saved. Your card is still filled in.")).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveValue("Changed words");
  await expect(page.getByRole("radio", { name: "Calls" })).toBeChecked();

  await page.unroute("**/api/tasks/*/sort");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  await page.goto("/ready");
  await expect(page.getByText("Changed words")).toHaveCount(1);
});

test("AC-002.6 a first try that was in fact saved files it once when tried again", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Saved but unanswered");
  await page.goto("/sort");
  await page.getByRole("radio", { name: "Computer" }).check({ force: true });
  let first = true;
  await page.route("**/api/tasks/*/sort", async (route) => {
    if (first) {
      first = false;
      await route.fetch();
      await route.abort();
      return;
    }
    await route.continue();
  });

  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("Sorting needs a connection.")).toBeVisible();
  await page.unroute("**/api/tasks/*/sort");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Sorting needs a connection.")).toHaveCount(0);
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  await page.goto("/ready");
  await expect(page.getByText("Saved but unanswered")).toHaveCount(1);
});

test("AC-002.6 an Undo that saved but lost its answer reopens the card on retry", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Undo me once");
  await fileFirst(page, "Undo me once");
  await expect(page.getByText("All sorted")).toBeVisible();

  let first = true;
  await page.route("**/api/tasks/*/undo-card", async (route) => {
    if (first) {
      first = false;
      await route.fetch();
      await route.abort();
      return;
    }
    await route.continue();
  });
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByText("Sorting needs a connection.")).toBeVisible();
  await page.unroute("**/api/tasks/*/undo-card");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Sorting needs a connection.")).toHaveCount(0);
  await expect(page.getByText("The undo didn't save.")).toBeVisible();
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByLabel("First step")).toHaveValue("Undo me once");
});

test("AC-002.6 a loose end sorted on another device says so and moves on", async ({
  page,
  use,
}, testInfo) => {
  await signUpByHand(page);
  const first = await catchByRequest(page, "Sorted elsewhere");
  await catchByRequest(page, "Still mine to sort");
  await page.goto("/sort");
  const places = await placesOn(page);
  const computer = places[0];
  if (!computer) throw new Error("the default places are missing");
  const accountId = await accountIdOn(page);
  await page.evaluate(
    async ({ id, placeId, changeId, accountId }) => {
      await fetch(`/api/tasks/${id}/sort`, {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ changeId, words: "Sorted elsewhere", placeId }),
      });
    },
    { id: first, placeId: computer.id, changeId: uuidv7(), accountId },
  );

  await page.getByRole("radio", { name: "Computer" }).check({ force: true });
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("That thought was already sorted elsewhere.")).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveValue("Still mine to sort");
  // The Unsorted count drops the ghost at once, not after the next refetch. A phone hides
  // the menu while sorting.
  if (testInfo.project.name.startsWith("desktop")) {
    await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();
  }
});

test("AC-002.6 an ended session opens sign-in in place, and the same account keeps the card", async ({
  page,
}) => {
  const email = await signUpByHand(page);
  await catchByRequest(page, "Keep this card");
  await page.goto("/sort");
  await page.getByLabel("First step").fill("Filled in before the session ended");
  await page.getByRole("radio", { name: "Errands" }).check({ force: true });
  await page.context().clearCookies();
  await page.getByRole("button", { name: "File it" }).click();

  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL(/\/sort$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveValue("Filled in before the session ended");
  await expect(page.getByRole("radio", { name: "Errands" })).toBeChecked();
});

test("AC-002.6 signing in to another account discards the card", async ({
  page,
  browser,
  baseURL,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "For the first account");
  await page.goto("/sort");
  await page.getByLabel("First step").fill("First account's card");
  await page.getByRole("radio", { name: "Home" }).check({ force: true });

  const other = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  const otherEmail = aFreshEmail();
  await signUpByHand(await other.newPage(), otherEmail, "a different horse");
  await other.close();

  await page.context().clearCookies();
  await page.getByRole("button", { name: "File it" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByLabel("Email").fill(otherEmail);
  await page.getByLabel("Password", { exact: true }).fill("a different horse");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByText("All sorted")).toBeVisible();
  await expect(page.getByLabel("First step")).toHaveCount(0);
});
