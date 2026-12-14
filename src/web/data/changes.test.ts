import { QueryClient } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import { createTaskChanges } from "./changes.ts";
import type { Answer } from "./request.ts";
import type { MovedAnswer, TaskDetail } from "./tasks.ts";

const account = "account-1";
const taskId = "018f0000-0000-7000-8000-000000000001";

function moved(words = "Task"): MovedAnswer {
  return {
    id: taskId,
    state: "later",
    words,
    placeId: null,
    readySince: null,
    withWhom: null,
    handedOverOn: null,
    doneAt: null,
    trashedAt: null,
    projectId: null,
    projectName: null,
    dueOn: null,
    bringBackOn: null,
    hiddenIn: null,
    leftProject: null,
    droppedBringBackOn: null,
  };
}

function detail(words = "Task"): TaskDetail {
  return {
    id: taskId,
    words,
    note: "",
    state: "later",
    placeId: null,
    withWhom: null,
    handedOverOn: null,
    readySince: null,
    doneAt: null,
    trashedAt: null,
    lastChangeId: null,
    projectId: null,
    projectName: null,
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

type Move = (input: { id: string; to: "later"; changeId: string }) => Promise<Answer<MovedAnswer>>;

function changesOf({
  move = vi.fn<Move>(async () => ({ ok: true, data: moved() })),
  restore = vi.fn(async () => ({
    ok: true as const,
    data: {
      ok: true as const,
      task: moved(),
      placeReplaced: false,
      hiddenIn: null,
      leftProject: null,
    },
  })),
  edit = vi.fn(async () => ({ ok: true as const, data: detail() })),
  client = new QueryClient(),
  makeId = vi.fn(() => "change-1"),
}: {
  move?: Move;
  restore?: ReturnType<typeof vi.fn>;
  edit?: ReturnType<typeof vi.fn>;
  client?: QueryClient;
  makeId?: ReturnType<typeof vi.fn>;
} = {}) {
  return {
    client,
    makeId,
    move,
    restore,
    edit,
    changes: createTaskChanges({
      accountId: () => account,
      client,
      makeId: makeId as () => string,
      move: move as never,
      restore: restore as never,
      edit: edit as never,
    }),
  };
}

describe("the one save in flight", () => {
  test("a second press while saving shares the first answer", async () => {
    const answer = deferred<Answer<MovedAnswer>>();
    const move = vi.fn<Move>(() => answer.promise);
    const { changes } = changesOf({ move });
    const first = changes.move({ id: taskId, to: "later" });
    const second = changes.move({ id: taskId, to: "later" });
    expect(move).toHaveBeenCalledTimes(1);
    answer.resolve({ ok: true, data: moved() });
    await expect(first).resolves.toMatchObject({ ok: true });
    await expect(second).resolves.toMatchObject({ ok: true });
  });

  test("a retry after a lost answer keeps the change ID", async () => {
    const move = vi
      .fn<Move>()
      .mockResolvedValueOnce({ ok: false, status: 0, code: "unreachable" })
      .mockResolvedValueOnce({ ok: true, data: moved() });
    const { changes } = changesOf({ move });
    await changes.move({ id: taskId, to: "later" });
    await changes.move({ id: taskId, to: "later" });
    expect(move.mock.calls[0]?.[0].changeId).toBe(move.mock.calls[1]?.[0].changeId);
  });

  test("a refused save gets a fresh change ID next time", async () => {
    const move = vi
      .fn<Move>()
      .mockResolvedValueOnce({ ok: false, status: 422, code: "invalid" })
      .mockResolvedValueOnce({ ok: true, data: moved() });
    const makeId = vi.fn().mockReturnValueOnce("change-1").mockReturnValueOnce("change-2");
    const { changes } = changesOf({ move, makeId });
    await changes.move({ id: taskId, to: "later" });
    await changes.move({ id: taskId, to: "later" });
    expect(move.mock.calls[0]?.[0].changeId).toBe("change-1");
    expect(move.mock.calls[1]?.[0].changeId).toBe("change-2");
  });

  test("forget starts again from a new ID", async () => {
    const move = vi
      .fn<Move>()
      .mockResolvedValueOnce({ ok: false, status: 500, code: "server_error" })
      .mockResolvedValueOnce({ ok: true, data: moved() });
    const makeId = vi.fn().mockReturnValueOnce("change-1").mockReturnValueOnce("change-2");
    const { changes } = changesOf({ move, makeId });
    await changes.move({ id: taskId, to: "later" });
    changes.forget();
    await changes.move({ id: taskId, to: "later" });
    expect(move.mock.calls[1]?.[0].changeId).toBe("change-2");
  });
});

describe("the cached lists after a save", () => {
  test("lists and counts are cancelled and made fresh, so an old answer can't win", async () => {
    const { changes, client } = changesOf();
    const listKey = ["tasks", "later", account];
    client.setQueryData(listKey, [{ id: taskId }]);
    const cancel = vi.spyOn(client, "cancelQueries");
    await changes.move({ id: taskId, to: "later" });
    expect(cancel).toHaveBeenCalledWith({ queryKey: ["tasks"] });
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
  });

  test("an edit puts the new task in its detail cache", async () => {
    const edit = vi.fn(async () => ({ ok: true as const, data: detail("New words") }));
    const { changes, client } = changesOf({ edit });
    await changes.edit({ id: taskId, words: "New words" });
    expect(client.getQueryData(["task", account, taskId])).toMatchObject({ words: "New words" });
  });

  test("restore carries the change it saw", async () => {
    const restore = vi.fn(async () => ({
      ok: true as const,
      data: {
        ok: true as const,
        task: moved(),
        placeReplaced: true,
        hiddenIn: null,
        leftProject: null,
      },
    }));
    const { changes } = changesOf({ restore });
    await changes.restore({ id: taskId, undoes: "trash-change" });
    expect(restore).toHaveBeenCalledWith({
      id: taskId,
      undoes: "trash-change",
      changeId: "change-1",
    });
  });
});
