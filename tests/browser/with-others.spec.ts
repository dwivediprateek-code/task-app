import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  createProjectByRequest,
  editTaskByRequest,
  moveByRequest,
  setDates,
  signUpByHand,
  todayOn,
} from "./setup.ts";

async function handOver(page: import("@playwright/test").Page, words: string, withWhom: string) {
  const id = await catchByRequest(page, words);
  await moveByRequest(page, id, "with_others", { withWhom });
  return id;
}

test("AC-003.4 With others shows who has it and can mark it done", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const id = await handOver(page, "Call the bank", "Sam");
  await handOver(page, "Waiting for the keys", "Alex");
  await page.goto("/with-others");
  await expect(page.getByRole("heading", { name: "With others" })).toBeVisible();
  await expect(page.getByText("Call the bank")).toBeVisible();
  await expect(page.getByText("Sam", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" }).first()).toHaveAttribute(
    "href",
    `/tasks/${id}`,
  );
  await expectAccessible();

  await use(page.getByRole("button", { name: "Done" }).first());
  await expect(page.getByText("Call the bank")).toHaveCount(0);
  await expect(page.getByText("Waiting for the keys")).toBeVisible();
  await page.goto("/done");
  await expect(page.getByText("Call the bank")).toBeVisible();
});

test("AC-003.4 Take it back asks for a place and makes it Ready", async ({ page, use }) => {
  await signUpByHand(page);
  await handOver(page, "Take me back", "Sam");
  await page.goto("/with-others");
  await use(page.getByRole("button", { name: "Take it back" }));
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("radio", { name: "Home" }).click({ force: true });
  await expect(page.getByText("Take me back")).toHaveCount(0);
  await page.goto("/ready");
  await expect(page.getByText("Take me back")).toBeVisible();
});

test("AC-003.4 an empty list and a failed load say so", async ({ page }) => {
  await signUpByHand(page);
  await page.route("**/api/tasks?state=with_others", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await page.goto("/with-others");
  await expect(page.getByText("Couldn't load this list.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.unroute("**/api/tasks?state=with_others");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Nothing is with anyone.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Unsorted" })).toBeVisible();
});

test("AC-003.4 a failed action keeps the row and offers Try again", async ({ page, use }) => {
  await signUpByHand(page);
  await handOver(page, "Try this twice", "Sam");
  await page.goto("/with-others");
  await page.route("**/api/tasks/*/move", (route) => route.abort());
  await use(page.getByRole("button", { name: "Done" }));
  await expect(page.getByText("Not saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Try this twice")).toBeVisible();

  await page.unroute("**/api/tasks/*/move");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("Try this twice")).toHaveCount(0);
});

test("AC-003.4 an action another device got to first says so and reloads", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await handOver(page, "Already handled", "Sam");
  await page.goto("/with-others");
  await page.route("**/api/tasks/*/move", (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "wrong_state" }),
    }),
  );
  await use(page.getByRole("button", { name: "Done" }));
  await expect(page.getByText("That task changed elsewhere.")).toBeVisible();
  await expect(page.getByText("Already handled")).toBeVisible();
  await page.unroute("**/api/tasks/*/move");
});

test("the day something was handed over reads day first, like every other date", async ({
  page,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Kitchen repair");
  const id = await handOver(page, "Quote for the tiles", "Sam");
  await editTaskByRequest(page, id, { projectId: project.id });
  // The first of this month: always in this year, so no year is added.
  const today = await todayOn(page);
  await setDates(page, id, { handedOverOn: `${today.slice(0, 8)}01` });
  const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
    new Date(`${today}T00:00:00Z`),
  );

  await page.goto("/with-others");
  await expect(page.getByText(`Sam · waiting since 1 ${month}`, { exact: true })).toBeVisible();
  await page.goto(`/tasks/${id}`);
  await expect(page.getByText(`With Sam since 1 ${month}`, { exact: true })).toBeVisible();
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByText(`With Sam since 1 ${month}`, { exact: true })).toBeVisible();
});
