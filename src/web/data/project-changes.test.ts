import { QueryClient } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import { createProjectChanges } from "./project-changes.ts";
import type { ProjectView } from "./projects.ts";
import type { Answer } from "./request.ts";
import type { TaskDetail } from "./tasks.ts";

const account = "account-1";
const projectId = "018f0000-0000-7000-8000-000000000001";

function project(state: ProjectView["state"] = "active"): ProjectView {
  return {
    id: projectId,
    name: "Move house",
    doneWhen: "",
    state,
    lastChangeId: "change-1",
  };
}

function detail(): TaskDetail {
  return {
    id: "018f0000-0000-7000-8000-000000000002",
    words: "Book a van",
    note: "",
    state: "ready",
    placeId: "place-1",
    withWhom: null,
    handedOverOn: null,
    readySince: null,
    doneAt: null,
    trashedAt: null,
    lastChangeId: null,
    projectId,
    projectName: "Move house",
    dueOn: null,
    bringBackOn: null,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

type Move = (input: {
  id: string;
  from: "active";
  to: "finished";
  tasks?: "finish" | "keep";
  changeId: string;
}) => Promise<Answer<ProjectView>>;

function changesOf({
  create = vi.fn(async () => ({ ok: true as const, data: project() })),
  edit = vi.fn(async () => ({ ok: true as const, data: project() })),
  move = vi.fn<Move>(async () => ({ ok: true, data: project("finished") })),
  restore = vi.fn(async () => ({
    ok: true as const,
    data: { project: project("active"), placesReplaced: 0 },
  })),
  addStep = vi.fn(async () => ({ ok: true as const, data: detail() })),
  client = new QueryClient(),
  makeId = vi.fn(() => "change-1"),
}: {
  create?: ReturnType<typeof vi.fn>;
  edit?: ReturnType<typeof vi.fn>;
  move?: Move;
  restore?: ReturnType<typeof vi.fn>;
  addStep?: ReturnType<typeof vi.fn>;
  client?: QueryClient;
  makeId?: ReturnType<typeof vi.fn>;
} = {}) {
  return {
    client,
    makeId,
    create,
    edit,
    move,
    restore,
    addStep,
    changes: createProjectChanges({
      accountId: () => account,
      client,
      makeId: makeId as () => string,
      create: create as never,
      edit: edit as never,
      move: move as never,
      restore: restore as never,
      addStep: addStep as never,
    }),
  };
}

describe("the one save in flight", () => {
  test("a second press while saving shares the first answer", async () => {
    const answer = deferred<Answer<ProjectView>>();
    const move = vi.fn<Move>(() => answer.promise);
    const { changes } = changesOf({ move });
    const first = changes.move({ id: projectId, from: "active", to: "finished", tasks: "finish" });
    const second = changes.move({ id: projectId, from: "active", to: "finished", tasks: "finish" });
    expect(move).toHaveBeenCalledTimes(1);
    answer.resolve({ ok: true, data: project("finished") });
    await expect(first).resolves.toMatchObject({ ok: true });
    await expect(second).resolves.toMatchObject({ ok: true });
  });

  test("a different choice is a different save", async () => {
    const first = deferred<Answer<ProjectView>>();
    const move = vi
      .fn<Move>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ ok: true, data: project("finished") });
    const { changes } = changesOf({ move });
    void changes.move({ id: projectId, from: "active", to: "finished", tasks: "finish" });
    await changes.move({ id: projectId, from: "active", to: "finished", tasks: "keep" });
    expect(move).toHaveBeenCalledTimes(2);
    first.resolve({ ok: true, data: project("finished") });
  });

  test("a retry after a lost answer keeps the change ID", async () => {
    const edit = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 0, code: "unreachable" })
      .mockResolvedValueOnce({ ok: true, data: project() });
    const { changes } = changesOf({ edit });
    await changes.edit({ id: projectId, name: "Move house" });
    await changes.edit({ id: projectId, name: "Move house" });
    expect(edit.mock.calls[0]?.[0].changeId).toBe(edit.mock.calls[1]?.[0].changeId);
  });

  test("a refused save gets a fresh change ID next time", async () => {
    const create = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        code: "invalid",
        fields: { name: "missing" },
      })
      .mockResolvedValueOnce({ ok: true, data: project() });
    const makeId = vi.fn().mockReturnValueOnce("change-1").mockReturnValueOnce("change-2");
    const { changes } = changesOf({ create, makeId });
    await changes.create({ id: projectId, name: "" });
    await changes.create({ id: projectId, name: "Move house" });
    expect(create.mock.calls[0]?.[0].changeId).toBe("change-1");
    expect(create.mock.calls[1]?.[0].changeId).toBe("change-2");
  });

  test("forget starts again from a new ID", async () => {
    const edit = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, code: "server_error" })
      .mockResolvedValueOnce({ ok: true, data: project() });
    const makeId = vi.fn().mockReturnValueOnce("change-1").mockReturnValueOnce("change-2");
    const { changes } = changesOf({ edit, makeId });
    await changes.edit({ id: projectId, name: "Move house" });
    changes.forget();
    await changes.edit({ id: projectId, name: "Move house" });
    expect(edit.mock.calls[1]?.[0].changeId).toBe("change-2");
  });
});

describe("the cached lists after a save", () => {
  test("a saved change refreshes the projects as well as the tasks", async () => {
    const { changes, client } = changesOf();
    const cancel = vi.spyOn(client, "cancelQueries");
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await changes.move({ id: projectId, from: "active", to: "finished" });
    const cancelled = cancel.mock.calls.map((call) => call[0]?.queryKey);
    expect(cancelled).toContainEqual(["projects", account]);
    const refreshed = invalidate.mock.calls.map((call) => call[0]?.queryKey);
    expect(refreshed).toContainEqual(["projects", account]);
    expect(refreshed).toContainEqual(["project", account]);
  });

  test("adding a step carries the step, its project and the change", async () => {
    const addStep = vi.fn(async () => ({ ok: true as const, data: detail() }));
    const { changes } = changesOf({ addStep });
    await changes.addStep({
      projectId,
      id: "018f0000-0000-7000-8000-000000000002",
      words: "Book a van",
      placeId: "place-1",
    });
    expect(addStep).toHaveBeenCalledWith({
      projectId,
      id: "018f0000-0000-7000-8000-000000000002",
      words: "Book a van",
      placeId: "place-1",
      changeId: "change-1",
    });
  });
});
