import { afterEach, expect, test, vi } from "vitest";
import {
  addStep,
  createProject,
  getProject,
  listProjects,
  moveProject,
  restoreProject,
} from "./projects.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function answered(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "taskapp-version": "test" },
  });
}

function fakeFetch(body: unknown, status = 200) {
  const mock = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(answered(body, status)),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}

const project = {
  id: "018f0000-0000-7000-8000-000000000001",
  name: "Move house",
  doneWhen: "Boxes are gone",
  state: "active",
  lastChangeId: "018f0000-0000-7000-8000-000000000002",
};

const task = {
  id: "018f0000-0000-7000-8000-000000000003",
  words: "Book a van",
  note: "",
  state: "ready",
  placeId: "place-1",
  withWhom: null,
  handedOverOn: null,
  readySince: "2026-12-13T09:00:00.000Z",
  doneAt: null,
  dueOn: null,
  bringBackOn: null,
  group: "ready",
  trashedAt: null,
  lastChangeId: "018f0000-0000-7000-8000-000000000004",
  projectId: project.id,
  projectName: project.name,
};

test("the Projects list is asked for on its own", async () => {
  const mock = fakeFetch([
    {
      id: project.id,
      name: project.name,
      ready: 2,
      withOthers: 1,
      comingBack: 0,
      lastChangeId: "c",
    },
  ]);
  const answer = await listProjects();
  expect(mock.mock.calls[0]).toEqual(["/api/projects", expect.objectContaining({ method: "GET" })]);
  expect(answer).toEqual({
    ok: true,
    data: [
      {
        id: project.id,
        name: project.name,
        ready: 2,
        withOthers: 1,
        comingBack: 0,
        lastChangeId: "c",
      },
    ],
  });
});

test("a project loads with its own tasks", async () => {
  const mock = fakeFetch({ ...project, tasks: [task] });
  const answer = await getProject(project.id);
  expect(mock.mock.calls[0]?.[0]).toBe(`/api/projects/${project.id}`);
  expect(answer).toMatchObject({ ok: true, data: { tasks: [{ id: task.id }] } });
});

test("a new project carries the ID made on the device", async () => {
  const mock = fakeFetch(project, 201);
  await createProject({
    id: project.id,
    changeId: "change-1",
    name: "Move house",
    doneWhen: "Boxes are gone",
  });
  const init = mock.mock.calls[0]?.[1] as RequestInit;
  expect(init.method).toBe("POST");
  expect(JSON.parse(String(init.body))).toEqual({
    id: project.id,
    changeId: "change-1",
    name: "Move house",
    doneWhen: "Boxes are gone",
  });
});

test("a step is added to its project", async () => {
  const mock = fakeFetch(task, 201);
  await addStep({
    projectId: project.id,
    id: task.id,
    changeId: "change-2",
    words: "Book a van",
    placeId: "place-1",
  });
  expect(mock.mock.calls[0]?.[0]).toBe(`/api/projects/${project.id}/steps`);
  const stepInit = mock.mock.calls[0]?.[1] as RequestInit;
  expect(JSON.parse(String(stepInit.body))).toMatchObject({
    id: task.id,
    changeId: "change-2",
    words: "Book a van",
    placeId: "place-1",
  });
});

test("moving a project sends the state it is in and the choice", async () => {
  const mock = fakeFetch(project);
  await moveProject({
    id: project.id,
    changeId: "change-3",
    from: "active",
    to: "finished",
    tasks: "keep",
  });
  expect(mock.mock.calls[0]?.[0]).toBe(`/api/projects/${project.id}/move`);
  const moveInit = mock.mock.calls[0]?.[1] as RequestInit;
  expect(JSON.parse(String(moveInit.body))).toEqual({
    changeId: "change-3",
    from: "active",
    to: "finished",
    tasks: "keep",
  });
});

test("a needed choice comes back with its counts", async () => {
  fakeFetch({ code: "choose", counts: { tasks: 3, done: 1 } }, 409);
  const answer = await moveProject({
    id: project.id,
    changeId: "change-4",
    from: "active",
    to: "trashed",
  });
  expect(answer).toEqual({
    ok: false,
    status: 409,
    code: "choose",
    counts: { tasks: 3, done: 1 },
  });
});

test("restoring a project says how many places were replaced", async () => {
  const mock = fakeFetch({ project, placesReplaced: 2, returned: 0 });
  const answer = await restoreProject({ id: project.id, changeId: "change-5" });
  expect(mock.mock.calls[0]?.[0]).toBe(`/api/projects/${project.id}/restore`);
  expect(answer).toEqual({ ok: true, data: { project, placesReplaced: 2, returned: 0 } });
});
