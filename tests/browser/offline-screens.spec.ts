import { expect, test } from "./app-test.ts";
import {
  accountIdOn,
  addStepByRequest,
  catchByRequest,
  changeTimeZone,
  createProjectByRequest,
  fileByRequest,
  moveByRequest,
  openSettings,
  placesOn,
  setDates,
  signUpByHand,
} from "./setup.ts";

async function copyData(page: import("@playwright/test").Page, key: unknown[]): Promise<unknown> {
  return page.evaluate(
    (serialized) =>
      new Promise<unknown>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const all = database.transaction("copies").objectStore("copies").getAll();
          all.onsuccess = () => {
            const found = (all.result as Array<{ key: string; data: unknown }>).find(
              (copy) => copy.key === serialized,
            );
            database.close();
            resolve(found?.data);
          };
          all.onerror = () => reject(all.error);
        };
      }),
    JSON.stringify(key),
  );
}

async function waitForCopy(
  page: import("@playwright/test").Page,
  key: unknown[],
  predicate: (data: unknown) => boolean = (data) => data !== undefined,
): Promise<void> {
  await expect.poll(async () => predicate(await copyData(page, key)), { timeout: 5000 }).toBe(true);
}

async function waitForSavedTimeZone(
  page: import("@playwright/test").Page,
  timeZone: string,
): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<unknown>((resolve, reject) => {
            const request = indexedDB.open("taskapp");
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const database = request.result;
              const get = database.transaction("meta").objectStore("meta").get("account");
              get.onsuccess = () => {
                resolve((get.result as { timeZone?: string } | undefined)?.timeZone);
                database.close();
              };
              get.onerror = () => reject(get.error);
            };
          }),
      ),
    )
    .toBe(timeZone);
}

async function seedTimes(
  page: import("@playwright/test").Page,
  options: { loadedAt: number; today: string; timeZone: string; key?: unknown[] },
): Promise<void> {
  await page.evaluate(
    ({ loadedAt, today, timeZone, key }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction(["copies", "meta"], "readwrite");
          const copies = transaction.objectStore("copies");
          const all = copies.getAll();
          all.onsuccess = () => {
            for (const copy of all.result as Array<Record<string, unknown>>) {
              if (!key || copy["key"] === key) copies.put({ ...copy, loadedAt });
            }
          };
          const meta = transaction.objectStore("meta");
          meta.put(today, "today");
          const account = meta.get("account");
          account.onsuccess = () => {
            const current = account.result as Record<string, unknown> | undefined;
            if (current) meta.put({ ...current, timeZone }, "account");
          };
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    { ...options, key: options.key ? JSON.stringify(options.key) : null },
  );
}

function countNonGet(page: import("@playwright/test").Page): () => number {
  let count = 0;
  page.on("request", (request) => {
    if (request.method() !== "GET") count += 1;
  });
  return () => count;
}

async function checkUnavailable(
  page: import("@playwright/test").Page,
  control: ReturnType<import("@playwright/test").Page["locator"]>,
  requests: () => number,
): Promise<void> {
  await expect(control).toHaveAttribute("aria-disabled", "true");
  await control.focus();
  await expect(control).toBeFocused();
  const before = requests();
  // A plain DOM click: Playwright's Firefox dispatchEvent on a checkbox crashes the content process.
  await control.evaluate((element) => (element as HTMLElement).click());
  await expect(page.locator("#offline-line")).toBeFocused();
  expect(requests()).toBe(before);
}

test.describe("on a device whose clock is in UTC", () => {
  // The account's zone must decide the line, whatever zone the computer running the test is in.
  test.use({ timezoneId: "UTC" });

  test("AC-010.6 the offline line shows the account's time zone and day when not today, then the time alone today, and reconnect keeps typed words", async ({
    page,
    context,
  }) => {
    await signUpByHand(page);
    await changeTimeZone(page, "Asia/Kolkata");
    const accountId = await accountIdOn(page);
    await page.goto("/ready");
    await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
    await waitForCopy(page, ["tasks", "ready", accountId]);
    // Going offline before the new zone is saved on the device would leave the line in UTC.
    await waitForSavedTimeZone(page, "Asia/Kolkata");

    await context.route("**/api/**", (route) => route.abort());
    await page.goto("/ready");
    await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
    await seedTimes(page, {
      loadedAt: Date.UTC(2026, 11, 14, 10, 42),
      today: "2026-12-16",
      timeZone: "Asia/Kolkata",
      key: ["tasks", "ready", accountId],
    });
    await page.reload();
    await expect(page.locator("#offline-line")).toHaveText(
      "Offline. As of Mon 14 Dec, 16:12. You can still catch thoughts.",
    );
    await seedTimes(page, {
      loadedAt: Date.UTC(2026, 11, 14, 10, 42),
      today: "2026-12-14",
      timeZone: "Asia/Kolkata",
    });
    await page.reload();
    await expect(page.locator("#offline-line")).toHaveText(
      "Offline. As of 16:12. You can still catch thoughts.",
    );

    const box = page.getByLabel("Catch a thought");
    await box.fill("Typed while offline");
    await context.unroute("**/api/**");
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.locator("#offline-line")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
    await expect(box).toHaveValue("Typed while offline");
  });
});

test("AC-010.6 the offline line uses the account's time zone without Settings ever being opened", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  await changeTimeZone(page, "Pacific/Auckland");
  const accountId = await accountIdOn(page);
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await waitForCopy(page, ["tasks", "ready", accountId]);
  await waitForSavedTimeZone(page, "Pacific/Auckland");

  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.locator("#offline-line")).toBeVisible();
});

test("AC-010.6 Ready offline: line, tick unavailable and no request", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("no place");
  await fileByRequest(page, { original: "Ready offline task", placeId: place.id });
  await page.goto("/ready");
  await expect(page.getByText("Ready offline task")).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "ready", accountId],
    (data) =>
      Array.isArray(data) &&
      data.some((task) => (task as { words?: string }).words === "Ready offline task"),
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Ready offline task")).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  const tick = page.getByLabel("Tick Ready offline task");
  await checkUnavailable(page, tick, requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 Unsorted offline: line and waiting thoughts with no saved copy still show under the message", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  await page.getByLabel("Catch a thought").fill("Caught while offline");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting to send", { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator("#offline-line")).toBeVisible();
  await expect(page.getByText("Caught while offline", { exact: true })).toBeVisible();
  await expectAccessible();
});

test("AC-010.6 an unsaved Unsorted screen says not saved yet and still lists waiting thoughts", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "POST") return route.abort();
    return route.continue();
  });
  const accountId = await accountIdOn(page);
  await page.getByLabel("Catch a thought").fill("Waiting under no copy");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Waiting under no copy", { exact: true })).toBeVisible();
  await waitForCopy(page, ["tasks", "unsorted", accountId]);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open("taskapp");
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const database = request.result;
              const count = database.transaction("thoughts").objectStore("thoughts").count();
              count.onsuccess = () => {
                resolve(count.result);
                database.close();
              };
              count.onerror = () => reject(count.error);
            };
          }),
      ),
    )
    .toBe(1);
  // Remove the saved Unsorted copy, as if the screen had never been loaded; keep the session.
  await page.evaluate(
    (accountId) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction("copies", "readwrite");
          const copies = transaction.objectStore("copies");
          const all = copies.getAll();
          all.onsuccess = () => {
            for (const copy of all.result as Array<{ account: string; key: string }>) {
              if (copy.key === JSON.stringify(["tasks", "unsorted", accountId])) {
                copies.delete([copy.account, copy.key]);
              }
            }
          };
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    accountId,
  );
  await context.route("**/api/**", (route) => route.abort());
  await page.goto("/unsorted");
  await expect(page.getByText("Not saved on this device yet. Connect to open it.")).toBeVisible();
  await expect(page.getByText("Waiting under no copy", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Catch a thought")).toBeVisible();
  await expectAccessible();
});

test("AC-010.6 a new screen with no saved copy says so; reconnecting removes the line", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.goto("/later");
  await expect(page.getByText("Not saved on this device yet. Connect to open it.")).toBeVisible();
  await expect(page.getByLabel("Catch a thought")).toBeVisible();
  await context.unroute("**/api/**");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Not saved on this device yet. Connect to open it.")).toHaveCount(0);
  await expect(page.locator("#offline-line")).toHaveCount(0);
  await expect(page.getByText("Nothing is kept for later.")).toBeVisible();
});

test("AC-010.6 a task page offline: fields read-only and Save unavailable", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("no place");
  const accountId = await accountIdOn(page);
  const task = await fileByRequest(page, { original: "Task offline fields", placeId: place.id });
  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByLabel("First step")).toHaveValue("Task offline fields");
  await waitForCopy(
    page,
    ["task", accountId, task.id],
    (data) => (data as { words?: string } | undefined)?.words === "Task offline fields",
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByLabel("First step")).toHaveValue("Task offline fields");
  await expect(page.getByLabel("First step")).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Note", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.locator('input[name="task-place"]').first()).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await expect(page.locator("#task-due")).toHaveAttribute("readonly", "");
  await expect(page.locator("#task-project")).toHaveAttribute("aria-disabled", "true");
  await checkUnavailable(page, page.getByRole("button", { name: "Save changes" }), requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 Projects list offline: line and Add a project unavailable", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  await createProjectByRequest(page, "Offline projects copy");
  await page.goto("/projects");
  await expect(page.getByText("Offline projects copy")).toBeVisible();
  await waitForCopy(
    page,
    ["projects", accountId],
    (data) =>
      Array.isArray(data) &&
      data.some((project) => (project as { name?: string }).name === "Offline projects copy"),
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Offline projects copy")).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  await checkUnavailable(page, page.getByRole("button", { name: "Add a project" }), requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 a project page offline: fields read-only and actions unavailable", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const project = await createProjectByRequest(page, "Project offline");
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("no place");
  await addStepByRequest(page, project.id, "Project task offline", place.id);
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "Project offline" })).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  const requests = countNonGet(page);
  await page.route("**/api/**", (route) => route.abort());
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator("#offline-line")).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Done when")).toHaveAttribute("readonly", "");
  await checkUnavailable(page, page.getByRole("button", { name: "Save" }), requests);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Tick Project task offline")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await checkUnavailable(page, page.getByRole("button", { name: "Finish" }), requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 With others offline: action unavailable", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const id = await catchByRequest(page, "With Sam offline");
  await moveByRequest(page, id, "with_others", { withWhom: "Sam" });
  await page.goto("/with-others");
  await expect(page.getByText("With Sam offline")).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "with_others", accountId],
    (data) =>
      Array.isArray(data) &&
      data.some((task) => (task as { words?: string }).words === "With Sam offline"),
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("With Sam offline")).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  await checkUnavailable(page, page.getByRole("button", { name: "Done" }), requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 Later offline: action unavailable", async ({ page, context, expectAccessible }) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const id = await catchByRequest(page, "Later offline task");
  await moveByRequest(page, id, "later");
  await page.goto("/later");
  await expect(page.getByText("Later offline task")).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "later", accountId],
    (data) =>
      Array.isArray(data) &&
      data.some((task) => (task as { words?: string }).words === "Later offline task"),
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Later offline task")).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  await checkUnavailable(page, page.getByRole("button", { name: "Make ready" }), requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 Coming back offline: line and saved list", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("no place");
  const task = await fileByRequest(page, { original: "Coming back offline", placeId: place.id });
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await setDates(page, task.id, { bringBackOn: tomorrow });
  await page.goto("/coming-back");
  await expect(page.getByText("Coming back offline")).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "coming_back", accountId],
    (data) =>
      Array.isArray(data) &&
      data.some((task) => (task as { words?: string }).words === "Coming back offline"),
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Coming back offline")).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 Done offline: action unavailable", async ({ page, context, expectAccessible }) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const id = await catchByRequest(page, "Done offline task");
  await moveByRequest(page, id, "done");
  await page.goto("/done");
  await expect(page.getByText("Done offline task")).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "done", accountId],
    (data) =>
      Array.isArray(data) &&
      data.some((task) => (task as { words?: string }).words === "Done offline task"),
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Done offline task")).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  await checkUnavailable(page, page.getByRole("button", { name: "Reopen" }), requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 Trash offline: action unavailable", async ({ page, context, expectAccessible }) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const id = await catchByRequest(page, "Trash offline task");
  await moveByRequest(page, id, "trashed");
  await page.goto("/trash");
  await expect(page.getByText("Trash offline task")).toBeVisible();
  await waitForCopy(
    page,
    ["tasks", "trashed", accountId],
    (data) =>
      Array.isArray(data) &&
      data.some((task) => (task as { words?: string }).words === "Trash offline task"),
  );
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Trash offline task")).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  await checkUnavailable(page, page.getByRole("button", { name: "Restore" }), requests);
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 More offline: saved counts and no mutating controls", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const id = await catchByRequest(page, "Done count offline");
  await moveByRequest(page, id, "done");
  await page.goto("/more");
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  const accountId = await accountIdOn(page);
  await expect.poll(() => copyData(page, ["tasks", "counts", accountId])).not.toBeUndefined();
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("heading", { name: "More" })).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  await expect(page.getByRole("link", { name: /Done/ })).toContainText("1");
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 Settings offline: server-backed controls unavailable, the shortcut switch still works", async ({
  page,
  context,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  await openSettings(page);
  await expect.poll(() => copyData(page, ["settings", accountId])).not.toBeUndefined();
  const requests = countNonGet(page);
  await context.route("**/api/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.locator("#offline-line")).toContainText("Offline. As of");
  await checkUnavailable(page, page.getByRole("button", { name: "Change password" }), requests);
  await expect(page.getByRole("button", { name: "Add a place" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  for (const id of ["settings-reset-day", "settings-time-zone"]) {
    const select = page.locator(`#${id}`);
    await expect(select).toHaveAttribute("aria-disabled", "true");
    await select.focus();
    await expect(select).toBeFocused();
  }
  const shortcuts = page.getByLabel("Keyboard shortcuts on this device");
  const before = await shortcuts.isChecked();
  await shortcuts.click();
  if (before) await expect(shortcuts).not.toBeChecked();
  else await expect(shortcuts).toBeChecked();
  await shortcuts.click();
  expect(requests()).toBe(0);
  await expectAccessible();
});

test("AC-010.6 sorting and the weekly reset show their lines offline, and S and W stay off", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  // A load still on its way when the connection is cut answers afterwards, and a real answer
  // rightly means connected again, which would take the line, and its focus, away.
  await page.waitForLoadState("networkidle");
  await context.route("**/api/**", (route) => route.abort());
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator("#offline-line")).toBeVisible();
  await page.keyboard.press("s");
  await expect(page.locator("#offline-line")).toBeFocused();
  await expect(page).toHaveURL(/\/unsorted$/);
  await page.keyboard.press("w");
  await expect(page.locator("#offline-line")).toBeFocused();
  await expect(page).toHaveURL(/\/unsorted$/);

  await page.goto("/sort");
  await expect(page.getByRole("heading", { name: "Sort" })).toBeVisible();
  await expect(page.getByText("Sorting needs a connection.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Ready" })).toBeVisible();
  await page.goto("/reset");
  await expect(page.getByRole("heading", { name: "Weekly reset" })).toBeVisible();
  await expect(page.getByText("The weekly reset needs a connection.")).toBeVisible();
  await page.goto("/reset/step");
  await expect(page.getByText("The weekly reset needs a connection.")).toBeVisible();
});
