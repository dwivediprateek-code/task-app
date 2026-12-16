import { expect, test } from "./app-test.ts";
import { catchByRequest, moveByRequest, placesOn, signUpByHand } from "./setup.ts";

async function doneTask(
  page: import("@playwright/test").Page,
  words: string,
  options: { placeId?: string; withWhom?: string } = {},
) {
  const id = await catchByRequest(page, words);
  if (options.withWhom) {
    await moveByRequest(page, id, "with_others", { withWhom: options.withWhom });
    await moveByRequest(page, id, "done");
  } else {
    await moveByRequest(page, id, "done", options.placeId ? { placeId: options.placeId } : {});
  }
  return id;
}

test("AC-003.6 Done is newest first, and Reopen uses its place", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const computer = (await placesOn(page))[0];
  if (!computer) throw new Error("the default places are missing");
  await doneTask(page, "Finished first", { placeId: computer.id });
  await page.waitForTimeout(20);
  await doneTask(page, "Finished last", { placeId: computer.id });
  await page.goto("/done");
  await expect(page.getByRole("heading", { name: "Done" })).toBeVisible();
  await expect(page.locator(".list-words")).toHaveText(["Finished last", "Finished first"]);
  await expectAccessible();

  const row = page.locator("[data-list-task]").filter({ hasText: "Finished last" });
  await use(row.getByRole("button", { name: "Reopen" }));
  await expect(row).toHaveCount(0);
  await page.goto("/ready");
  await expect(page.getByText("Finished last")).toBeVisible();
});

test("AC-003.6 Reopen without a place asks, and cancelling leaves it Done", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await doneTask(page, "No place now", { withWhom: "Sam" });
  await page.goto("/done");
  const row = page.locator("[data-list-task]").filter({ hasText: "No place now" });
  await use(row.getByRole("button", { name: "Reopen" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(row).toBeVisible();
  await expect(page.getByText("Nothing is done in the last 90 days.")).toHaveCount(0);

  await use(row.getByRole("button", { name: "Reopen" }));
  await page.getByRole("radio", { name: "Errands" }).click({ force: true });
  await expect(row).toHaveCount(0);
  await page.goto("/ready");
  await expect(page.getByText("No place now")).toBeVisible();

  // Reopening drops the name.
  const task = await page.evaluate(async (words) => {
    const session = (await fetch("/api/session").then((answer) => answer.json())) as {
      account: { id: string };
    };
    const tasks = (await fetch("/api/tasks?state=ready", {
      headers: { "taskapp-account": session.account.id },
    }).then((answer) => answer.json())) as { id: string; words: string }[];
    const found = tasks.find((item) => item.words === words);
    if (!found) throw new Error("the task is not Ready");
    return fetch(`/api/tasks/${found.id}`, {
      headers: { "taskapp-account": session.account.id },
    }).then((answer) => answer.json());
  }, "No place now");
  expect(task.withWhom).toBeNull();
});

test("AC-003.6 an empty Done and a failed load say so", async ({ page }) => {
  await signUpByHand(page);
  await page.route("**/api/tasks?state=done", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await page.goto("/done");
  await expect(page.getByText("Couldn't load this list.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute("**/api/tasks?state=done");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Nothing is done in the last 90 days.")).toBeVisible();
});
