import { expect, type Page } from "@playwright/test";
import { uuidv7 } from "uuidv7";

export function aFreshEmail(): string {
  return `${globalThis.crypto.randomUUID()}@example.com`;
}

/** Signs up through the screens, then opens Unsorted, so the tests of 001 keep their start. */
export async function signUpByHand(
  page: Page,
  email = aFreshEmail(),
  password = "correct horse",
): Promise<string> {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.getByRole("link", { name: /Unsorted/ }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  return email;
}

/** Settings lives under More now, so every test reaches it the same way. */
export async function openSettings(page: Page): Promise<void> {
  await page.getByRole("link", { name: "More" }).click();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
}

async function accountIdOn(page: Page): Promise<string> {
  const session = (await page.evaluate(() =>
    fetch("/api/session").then((answer) => answer.json()),
  )) as { account: { id: string } };
  return session.account.id;
}

export type TestPlace = { id: string; name: string; colour: string };
export type TestReadyTask = {
  id: string;
  words: string;
  placeId: string;
  readySince: string;
};

export async function placesOn(page: Page): Promise<TestPlace[]> {
  const accountId = await accountIdOn(page);
  return page.evaluate(
    (accountId) =>
      fetch("/api/places", { headers: { "taskapp-account": accountId } }).then((answer) =>
        answer.json(),
      ),
    accountId,
  ) as Promise<TestPlace[]>;
}

export type TestProject = {
  id: string;
  name: string;
  doneWhen: string;
  state: string;
  lastChangeId: string;
};

/** Makes a project through the requests, so list tests start with one. */
export async function createProjectByRequest(
  page: Page,
  name: string,
  doneWhen = "",
): Promise<TestProject> {
  const accountId = await accountIdOn(page);
  const id = uuidv7();
  const changeId = uuidv7();
  return page.evaluate(
    async ({ id, changeId, name, doneWhen, accountId }) => {
      const answer = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ id, changeId, name, doneWhen }),
      });
      if (!answer.ok) throw new Error(`creating a project answered ${answer.status}`);
      return answer.json();
    },
    { id, changeId, name, doneWhen, accountId },
  ) as Promise<TestProject>;
}

/** Adds a step to a project through the requests, making a Ready task. */
export async function addStepByRequest(
  page: Page,
  projectId: string,
  words: string,
  placeId: string,
): Promise<TestReadyTask> {
  const accountId = await accountIdOn(page);
  const id = uuidv7();
  const changeId = uuidv7();
  return page.evaluate(
    async ({ projectId, id, changeId, words, placeId, accountId }) => {
      const answer = await fetch(`/api/projects/${projectId}/steps`, {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ id, changeId, words, placeId }),
      });
      if (!answer.ok) throw new Error(`adding a step answered ${answer.status}`);
      return answer.json();
    },
    { projectId, id, changeId, words, placeId, accountId },
  ) as Promise<TestReadyTask>;
}

/** Files a thought through the requests, so a Ready test doesn't have to sort by hand. */
export async function catchByRequest(page: Page, words: string, note = ""): Promise<string> {
  const accountId = await accountIdOn(page);
  const id = uuidv7();
  await page.evaluate(
    async ({ id, words, note, accountId }) => {
      const answer = await fetch("/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ id, words, note }),
      });
      if (!answer.ok) throw new Error(`catching answered ${answer.status}`);
    },
    { id, words, note, accountId },
  );
  return id;
}

export async function fileByRequest(
  page: Page,
  {
    original,
    words = original,
    note = "",
    placeId,
  }: { original?: string; words?: string; note?: string; placeId: string },
): Promise<TestReadyTask> {
  if (!original && !words) throw new Error("fileByRequest needs words");
  const accountId = await accountIdOn(page);
  const id = await catchByRequest(page, original ?? (words as string), note);
  const changeId = uuidv7();
  return page.evaluate(
    async ({ id, changeId, words, placeId, accountId }) => {
      const answer = await fetch(`/api/tasks/${id}/sort`, {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ changeId, words, placeId }),
      });
      if (!answer.ok) throw new Error(`filing answered ${answer.status}`);
      return answer.json();
    },
    { id, changeId, words: words as string, placeId, accountId },
  ) as Promise<TestReadyTask>;
}

/** Moves a task through the request, so a list test doesn't have to open the card. */
export async function moveByRequest(
  page: Page,
  id: string,
  to: "ready" | "with_others" | "later" | "done" | "trashed",
  fields: { words?: string; placeId?: string; withWhom?: string } = {},
): Promise<void> {
  const accountId = await accountIdOn(page);
  const changeId = uuidv7();
  await page.evaluate(
    async ({ id, to, fields, changeId, accountId }) => {
      const answer = await fetch(`/api/tasks/${id}/move`, {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ changeId, to, ...fields }),
      });
      if (!answer.ok) throw new Error(`moving answered ${answer.status}`);
    },
    { id, to, fields, changeId, accountId },
  );
}

/** Edits a task through the request, so a test can act like another device. */
export async function editTaskByRequest(
  page: Page,
  id: string,
  fields: { words?: string; note?: string; placeId?: string | null; projectId?: string | null },
): Promise<void> {
  const accountId = await accountIdOn(page);
  const changeId = uuidv7();
  await page.evaluate(
    async ({ id, fields, changeId, accountId }) => {
      const answer = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ changeId, ...fields }),
      });
      if (!answer.ok) throw new Error(`editing answered ${answer.status}`);
    },
    { id, fields, changeId, accountId },
  );
}

/** Reads the active projects, so a test can see what a card made. */
export async function listProjectsByRequest(page: Page): Promise<TestProject[]> {
  const accountId = await accountIdOn(page);
  return page.evaluate(
    (accountId) =>
      fetch("/api/projects", { headers: { "taskapp-account": accountId } }).then((answer) =>
        answer.json(),
      ),
    accountId,
  ) as Promise<TestProject[]>;
}

export type TestProjectDetail = TestProject & {
  tasks: Array<{
    id: string;
    words: string;
    state: "ready" | "with_others" | "later" | "done";
  }>;
};

/** Reads a project as its page does, so a test can see the state a move left behind. */
export async function getProjectByRequest(
  page: Page,
  projectId: string,
): Promise<TestProjectDetail> {
  const accountId = await accountIdOn(page);
  return page.evaluate(
    async ({ projectId, accountId }) => {
      const answer = await fetch(`/api/projects/${projectId}`, {
        headers: { "taskapp-account": accountId },
      });
      if (!answer.ok) throw new Error(`reading the project answered ${answer.status}`);
      return answer.json();
    },
    { projectId, accountId },
  ) as Promise<TestProjectDetail>;
}

/** Moves a project through the request, so a test can change it elsewhere. */
export async function moveProjectByRequest(
  page: Page,
  projectId: string,
  from: "active" | "later" | "finished" | "trashed",
  to: "active" | "later" | "finished" | "trashed",
  tasks?: "finish" | "keep" | "delete",
): Promise<void> {
  const accountId = await accountIdOn(page);
  const changeId = uuidv7();
  await page.evaluate(
    async ({ projectId, from, to, tasks, changeId, accountId }) => {
      const answer = await fetch(`/api/projects/${projectId}/move`, {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ changeId, from, to, ...(tasks ? { tasks } : {}) }),
      });
      if (!answer.ok) throw new Error(`moving the project answered ${answer.status}`);
    },
    { projectId, from, to, tasks, changeId, accountId },
  );
}

export type TestListTask = {
  id: string;
  words: string;
  kind?: string;
  projectId?: string | null;
  projectName?: string | null;
  trashedWithProject?: boolean;
  dueOn?: string | null;
  bringBackOn?: string | null;
};

/** Reads a task list, so a test can see where a task ended up. */
export async function listByRequest(
  page: Page,
  state: "ready" | "coming_back" | "with_others" | "later" | "done" | "trashed",
): Promise<TestListTask[]> {
  const accountId = await accountIdOn(page);
  return page.evaluate(
    async ({ state, accountId }) => {
      const answer = await fetch(`/api/tasks?state=${state}`, {
        headers: { "taskapp-account": accountId },
      });
      if (!answer.ok) throw new Error(`reading ${state} answered ${answer.status}`);
      return answer.json();
    },
    { state, accountId },
  ) as Promise<TestListTask[]>;
}

/** Sets a task's due and bring back days, as one of the test-only routes does. */
export async function setDates(
  page: Page,
  taskId: string,
  dates: { dueOn?: string | null; bringBackOn?: string | null },
): Promise<void> {
  const answer = await page.evaluate(
    async ({ taskId, dates }) =>
      fetch("/test/dates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ taskId, ...dates }),
      }).then((response) => response.status),
    { taskId, dates },
  );
  if (answer !== 200) throw new Error(`setting dates answered ${answer}`);
}

/** Changes the account's time zone, so a test can travel without touching the computer's clock. */
export async function changeTimeZone(page: Page, timeZone: string): Promise<void> {
  const accountId = await accountIdOn(page);
  const answer = await page.evaluate(
    async ({ timeZone, accountId }) =>
      fetch("/test/time-zone", {
        method: "POST",
        headers: { "content-type": "application/json", "taskapp-account": accountId },
        body: JSON.stringify({ timeZone }),
      }).then((response) => response.status),
    { timeZone, accountId },
  );
  if (answer !== 200) throw new Error(`changing the time zone answered ${answer}`);
}

/** The server's day, taken from an answer's header and never from the computer's clock. */
export async function todayOn(page: Page): Promise<string> {
  const accountId = await accountIdOn(page);
  const today = await page.evaluate(async (accountId) => {
    const answer = await fetch("/api/tasks/counts", {
      headers: { "taskapp-account": accountId },
    });
    return answer.headers.get("taskapp-today");
  }, accountId);
  if (!today) throw new Error("the answer said nothing about its day");
  return today;
}
