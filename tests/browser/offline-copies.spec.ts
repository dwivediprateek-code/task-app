import { expect, test } from "./app-test.ts";
import {
  accountIdOn,
  addStepByRequest,
  aFreshEmail,
  catchByRequest,
  createProjectByRequest,
  editTaskByRequest,
  fileByRequest,
  openSettings,
  placesOn,
  signUpByHand,
} from "./setup.ts";

async function copiesCount(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const count = database.transaction("copies").objectStore("copies").count();
          count.onsuccess = () => {
            resolve(count.result);
            database.close();
          };
          count.onerror = () => reject(count.error);
        };
      }),
  );
}

async function metaValue(page: import("@playwright/test").Page, name: string): Promise<unknown> {
  return page.evaluate(
    (name) =>
      new Promise<unknown>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const get = database.transaction("meta").objectStore("meta").get(name);
          get.onsuccess = () => {
            resolve(get.result);
            database.close();
          };
          get.onerror = () => reject(get.error);
        };
      }),
    name,
  );
}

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

async function ago(page: import("@playwright/test").Page, days: number): Promise<void> {
  await page.evaluate(
    (days) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction(["copies", "meta"], "readwrite");
          const copies = transaction.objectStore("copies");
          const old = Date.now() - days * 24 * 60 * 60 * 1000;
          const all = copies.getAll();
          all.onsuccess = () => {
            for (const copy of all.result as Array<Record<string, unknown>>) {
              copies.put({ ...copy, usedAt: old, loadedAt: old });
            }
            transaction.objectStore("meta").put(old, "newestCopy");
          };
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    days,
  );
}

test("AC-010.6 saved copies of Ready, Unsorted, a task and a project open offline after a reload", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
  const taskId = await catchByRequest(page, "Saved thought");
  const project = await createProjectByRequest(page, "Saved project");
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("the default places are missing");
  await addStepByRequest(page, project.id, "Step in saved project", place.id);

  await page.goto("/ready");
  await expect(page.getByText("Step in saved project", { exact: true })).toBeVisible();
  await expect
    .poll(async () => {
      const data = (await copyData(page, ["tasks", "ready", accountId])) as
        | Array<{ words: string }>
        | undefined;
      return data?.some((task) => task.words === "Step in saved project");
    })
    .toBe(true);
  await page.goto("/unsorted");
  await expect(page.getByText("Saved thought", { exact: true })).toBeVisible();
  await expect
    .poll(async () => {
      const data = (await copyData(page, ["tasks", "unsorted", accountId])) as
        | Array<{ words: string }>
        | undefined;
      return data?.some((task) => task.words === "Saved thought");
    })
    .toBe(true);
  await page.goto(`/tasks/${taskId}`);
  await expect(page.getByLabel("First step")).toHaveValue("Saved thought");
  await expect
    .poll(async () => {
      const data = (await copyData(page, ["task", accountId, taskId])) as
        | { words?: string }
        | undefined;
      return data?.words;
    })
    .toBe("Saved thought");
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "Saved project" })).toBeVisible();
  await expect
    .poll(async () => {
      const data = (await copyData(page, ["project", accountId, project.id])) as
        | { name?: string }
        | undefined;
      return data?.name;
    })
    .toBe("Saved project");
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect
    .poll(async () => {
      const data = (await copyData(page, ["projects", accountId])) as
        | Array<{ name: string }>
        | undefined;
      return data?.some((projectEntry) => projectEntry.name === "Saved project");
    })
    .toBe(true);
  await expect.poll(() => copiesCount(page), { timeout: 5000 }).toBeGreaterThanOrEqual(8);
  await expect.poll(() => metaValue(page, "account")).toMatchObject({ id: expect.any(String) });

  await context.route("**/api/**", (route) => route.abort());
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByText("Step in saved project", { exact: true })).toBeVisible();
  await page.goto("/unsorted");
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByText("Saved thought", { exact: true })).toBeVisible();
  await page.goto(`/tasks/${taskId}`);
  await expect(page.getByLabel("First step")).toHaveValue("Saved thought");
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "Saved project" })).toBeVisible();
});

test("AC-010.4 and AC-010.7 signing out removes every saved copy and the saved account", async ({
  page,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "A thought to save");
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect.poll(() => copiesCount(page)).toBeGreaterThan(0);
  await expect(metaValue(page, "account")).not.toBeUndefined();

  await openSettings(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect.poll(() => copiesCount(page)).toBe(0);
  await expect.poll(() => metaValue(page, "account")).toBeUndefined();
});

test("AC-010.7 another account sees none of the first account's saved copies", async ({
  page,
  browser,
  baseURL,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "Secret of the first account");
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect.poll(() => copiesCount(page)).toBeGreaterThan(0);

  const otherEmail = aFreshEmail();
  const other = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL ? { baseURL } : {}),
  });
  await signUpByHand(await other.newPage(), otherEmail, "another horse");
  await other.close();

  // The browser's session ended. The page finds out at start and removes the old copies first.
  await page.context().clearCookies();
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect.poll(() => copiesCount(page)).toBe(0);
  expect(await metaValue(page, "account")).toBeUndefined();

  await page.getByLabel("Email").fill(otherEmail);
  await page.getByLabel("Password", { exact: true }).fill("another horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
  await page.getByRole("link", { name: "Unsorted (0)" }).click();
  await expect(page.getByText("Secret of the first account", { exact: true })).toHaveCount(0);
});

test("AC-010.7 a saved copy dated 31 days ago is dropped at start and shows sign-in offline", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  await catchByRequest(page, "An old saved copy");
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect.poll(() => copiesCount(page)).toBeGreaterThan(0);
  await expect.poll(() => metaValue(page, "newestCopy")).toEqual(expect.any(Number));
  await page.waitForTimeout(50);
  await ago(page, 31);

  await context.route("**/api/**", (route) => route.abort());
  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("You're offline. Connect to sign in.")).toBeVisible();
  await expect(page.getByLabel("Catch a thought")).toHaveCount(0);
  await expect(page.getByText("An old saved copy", { exact: true })).toHaveCount(0);
  await expect.poll(() => copiesCount(page)).toBe(0);
  expect(await metaValue(page, "account")).toBeUndefined();
});

test("AC-010.6 a task page opened from its saved copy takes a project cleared on another device", async ({
  page,
}) => {
  await signUpByHand(page);
  const [place] = await placesOn(page);
  if (!place) throw new Error("no place");
  const task = await fileByRequest(page, { words: "Belongs nowhere now", placeId: place.id });
  const project = await createProjectByRequest(page, "Old project");
  await editTaskByRequest(page, task.id, { projectId: project.id });
  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByLabel("Project")).toHaveValue(project.id);

  // Another device takes it out of the project; this page hears it when it comes to the front.
  await editTaskByRequest(page, task.id, { projectId: null });
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByLabel("Project")).toHaveValue("");
});
