import { uuidv7 } from "uuidv7";
import { expect, test } from "./app-test.ts";
import { catchByRequest, moveByRequest, signUpByHand } from "./setup.ts";

async function throwAway(page: import("@playwright/test").Page, words: string) {
  const id = await catchByRequest(page, words);
  await moveByRequest(page, id, "trashed");
  return id;
}

test("AC-003.7 Trash shows days left and restores to the state it had", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await throwAway(page, "From a loose end");
  const someone = await catchByRequest(page, "From someone else");
  await moveByRequest(page, someone, "with_others", { withWhom: "Sam" });
  await moveByRequest(page, someone, "trashed");

  await page.goto("/trash");
  await expect(page.getByRole("heading", { name: "Trash" })).toBeVisible();
  await expect(page.getByText("From a loose end")).toBeVisible();
  await expect(page.getByText("30 days left").first()).toBeVisible();
  await expectAccessible();

  const someoneRow = page.locator("[data-list-task]").filter({ hasText: "From someone else" });
  await use(someoneRow.getByRole("button", { name: "Restore" }));
  await expect(someoneRow).toHaveCount(0);
  // AC-003.7: the answer outlives the row it restored.
  await expect(page.getByText("Restored.", { exact: true })).toBeVisible();
  await page.goto("/with-others");
  await expect(page.getByText("From someone else")).toBeVisible();
  await expect(page.getByText("Sam", { exact: false })).toBeVisible();
});

test("AC-003.7 a task changed on another device says so and is left alone", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  const id = await throwAway(page, "Changed in the bin");
  await page.goto("/trash");
  const row = page.locator("[data-list-task]").filter({ hasText: "Changed in the bin" });
  await expect(row).toBeVisible();

  // Another device edits the note, which is a newer change.
  const changeId = uuidv7();
  await page.evaluate(
    async ({ id, changeId }) => {
      const session = (await fetch("/api/session").then((answer) => answer.json())) as {
        account: { id: string };
      };
      const answer = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "taskapp-account": session.account.id },
        body: JSON.stringify({ changeId, note: "changed elsewhere" }),
      });
      if (!answer.ok) throw new Error(`editing answered ${answer.status}`);
    },
    { id, changeId },
  );

  await use(row.getByRole("button", { name: "Restore" }));
  await expect(page.getByText("That task changed elsewhere.")).toBeVisible();
  await expect(row).toBeVisible();
});

test("AC-003.7 an empty Trash and a failed load say so", async ({ page }) => {
  await signUpByHand(page);
  await page.route("**/api/tasks?state=trashed", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await page.goto("/trash");
  await expect(page.getByText("Couldn't load this list.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute("**/api/tasks?state=trashed");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Trash is empty.")).toBeVisible();
});

test("AC-003.7 a task whose place is gone goes to Anywhere and says so", async ({ page, use }) => {
  await signUpByHand(page);
  const id = await throwAway(page, "Place left behind");
  await page.goto("/trash");
  const row = page.locator("[data-list-task]").filter({ hasText: "Place left behind" });
  await expect(row).toBeVisible();
  await page.route("**/api/tasks/*/restore", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({
        ok: true,
        placeReplaced: true,
        task: {
          id,
          state: "ready",
          words: "Place left behind",
          placeId: null,
          readySince: "2026-12-13T09:00:00.000Z",
          withWhom: null,
          handedOverOn: null,
          doneAt: null,
          trashedAt: null,
          projectId: null,
          projectName: null,
          dueOn: null,
          bringBackOn: null,
        },
        hiddenIn: null,
        leftProject: null,
        comingBackOn: null,
        returned: false,
      }),
    }),
  );
  await use(row.getByRole("button", { name: "Restore" }));
  await expect(page.getByText("Its place was gone, so it is in Anywhere.")).toBeVisible();
  await page.unroute("**/api/tasks/*/restore");
});

test("AC-003.7 restoring after 30 days says it is gone", async ({ page, use }) => {
  await signUpByHand(page);
  await throwAway(page, "Too late");
  await page.goto("/trash");
  const row = page.locator("[data-list-task]").filter({ hasText: "Too late" });
  await page.route("**/api/tasks/*/restore", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "not_found" }),
    }),
  );
  await use(row.getByRole("button", { name: "Restore" }));
  await expect(page.getByText("It's gone. Trash keeps things for 30 days.")).toBeVisible();
  await expect(row).toBeVisible();
  await page.unroute("**/api/tasks/*/restore");
});
