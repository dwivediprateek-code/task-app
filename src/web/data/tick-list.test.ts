import { uuidv7 } from "uuidv7";
import { afterEach, beforeEach, describe, expect, type Mock, test, vi } from "vitest";
import type { ReadyItem } from "./tasks.ts";
import { createTickList, type TickOutcome } from "./tick-list.ts";

function taskOf(words: string): ReadyItem {
  return {
    id: uuidv7(),
    words,
    placeId: "place",
    readySince: "2026-12-13T09:00:00.000Z",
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

type Finish = (taskId: string, changeId: string) => Promise<TickOutcome>;
type UndoFinish = (taskId: string, changeId: string, undoes: string) => Promise<TickOutcome>;

function listOf({
  finish = vi.fn<Finish>(async () => ({ ok: true })),
  undoFinish = vi.fn<UndoFinish>(async () => ({ ok: true })),
  onSettled,
}: {
  finish?: Mock<Finish>;
  undoFinish?: Mock<UndoFinish>;
  onSettled?: (task: ReadyItem) => void;
} = {}) {
  return {
    finish,
    undoFinish,
    list: createTickList({
      now: () => new Date(),
      makeId: () => uuidv7(),
      finish,
      undoFinish,
      ...(onSettled ? { onSettled } : {}),
    }),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T09:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("AC-002.9 a tick and its five seconds", () => {
  test("a saved tick stays struck through for 5 seconds, then goes", async () => {
    const { list } = listOf();
    const task = taskOf("Buy milk");
    await list.tick(task);
    expect(list.getSnapshot().tasks).toEqual([
      { task, status: "ticked", retry: "finish", paused: false },
    ]);

    await vi.advanceTimersByTimeAsync(4_999);
    expect(list.getSnapshot().tasks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("the five seconds wait while Undo has focus or the pointer", async () => {
    const { list } = listOf();
    const task = taskOf("Wait for me");
    await list.tick(task);
    list.hold(task.id, "focus", true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(list.getSnapshot().tasks).toHaveLength(1);
    expect(list.getSnapshot().tasks[0]?.paused).toBe(true);

    list.hold(task.id, "focus", false);
    await vi.advanceTimersByTimeAsync(0);
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("several ticks have their own five seconds", async () => {
    const { list } = listOf();
    const first = taskOf("First");
    const second = taskOf("Second");
    await list.tick(first);
    await vi.advanceTimersByTimeAsync(2_000);
    await list.tick(second);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(list.getSnapshot().tasks.map((entry) => entry.task.id)).toEqual([second.id]);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("a slow save keeps the task until its answer", async () => {
    const answer = deferred<TickOutcome>();
    const finish = vi.fn<Finish>(() => answer.promise);
    const { list } = listOf({ finish });
    const task = taskOf("Slow save");
    const ticked = list.tick(task);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(list.getSnapshot().tasks[0]?.status).toBe("saving");
    answer.resolve({ ok: true });
    await ticked;
    // Its five seconds had already passed, so it goes as soon as the answer is in.
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("a failed tick offers Try again, with the same change ID", async () => {
    const finish = vi
      .fn<Finish>()
      .mockResolvedValueOnce({ ok: false, code: "failed" })
      .mockResolvedValueOnce({ ok: true });
    const { list } = listOf({ finish });
    const task = taskOf("Try twice");
    await list.tick(task);
    expect(list.getSnapshot().tasks[0]?.status).toBe("not-saved");
    await list.retry(task.id);
    expect(list.getSnapshot().tasks[0]?.status).toBe("ticked");
    expect(finish.mock.calls[0]?.[1]).toBe(finish.mock.calls[1]?.[1]);
  });
});

describe("AC-002.9 undo, leaving and a fresh list", () => {
  test("undo before it goes removes it and puts it back where it was", async () => {
    const { list, undoFinish } = listOf();
    const task = taskOf("Undo me");
    await list.tick(task);
    await list.undo(task.id);
    expect(undoFinish).toHaveBeenCalledTimes(1);
    expect(undoFinish.mock.calls[0]?.[0]).toBe(task.id);
    expect(undoFinish.mock.calls[0]?.[2]).toBeTypeOf("string");
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("undo pressed during a save waits for the answer", async () => {
    const saving = deferred<TickOutcome>();
    const undoing = deferred<TickOutcome>();
    const finish = vi.fn<Finish>(() => saving.promise);
    const undoFinish = vi.fn<UndoFinish>(() => undoing.promise);
    const { list } = listOf({ finish, undoFinish });
    const task = taskOf("Waits for the save");
    const ticked = list.tick(task);
    void list.undo(task.id);
    expect(undoFinish).not.toHaveBeenCalled();
    saving.resolve({ ok: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(undoFinish).toHaveBeenCalledTimes(1);
    undoing.resolve({ ok: true });
    await ticked;
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("an undo that couldn't save stays struck through, with Try again", async () => {
    const undoFinish = vi
      .fn<UndoFinish>()
      .mockResolvedValueOnce({ ok: false, code: "failed" })
      .mockResolvedValueOnce({ ok: true });
    const { list } = listOf({ undoFinish });
    const task = taskOf("Still here");
    await list.tick(task);
    await list.undo(task.id);
    expect(list.getSnapshot().tasks[0]?.status).toBe("not-saved");
    expect(list.getSnapshot().tasks[0]?.retry).toBe("undo");
    await list.retry(task.id);
    expect(undoFinish).toHaveBeenCalledTimes(2);
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("leaving Ready drops finished ticks but keeps a failed one", async () => {
    const finish = vi
      .fn<Finish>()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, code: "failed" });
    const { list } = listOf({ finish });
    const finished = taskOf("Finished");
    const failed = taskOf("Failed");
    await list.tick(finished);
    await list.tick(failed);
    list.leave();
    expect(list.getSnapshot().tasks.map((entry) => entry.task.id)).toEqual([failed.id]);
  });

  test("a fresh list without a failed tick means its save worked, so it goes", async () => {
    const finish = vi.fn<Finish>(async () => ({ ok: false, code: "failed" }));
    const { list } = listOf({ finish });
    const task = taskOf("Already done");
    await list.tick(task);
    expect(list.getSnapshot().tasks[0]?.status).toBe("not-saved");
    list.dropGone([]);
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("a saved tick keeps its five seconds even when the fresh list has dropped it", async () => {
    const { list } = listOf();
    const task = taskOf("Still undoable");
    await list.tick(task);
    list.dropGone([]);
    expect(list.getSnapshot().tasks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(list.getSnapshot().tasks).toEqual([]);
  });

  test("a tick that saved after all settles when a fresh list drops it", async () => {
    const finish = vi.fn<Finish>(async () => ({ ok: false, code: "failed" }));
    const onSettled = vi.fn<(task: ReadyItem) => void>();
    const { list } = listOf({ finish, onSettled });
    const task = taskOf("Saved after all");
    await list.tick(task);
    list.dropGone([]);
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled.mock.calls[0]?.[0].id).toBe(task.id);
  });

  test("a failed undo that a fresh list drops is not settled", async () => {
    const undoFinish = vi.fn<UndoFinish>(async () => ({ ok: false, code: "failed" }));
    const onSettled = vi.fn<(task: ReadyItem) => void>();
    const { list } = listOf({ undoFinish, onSettled });
    const task = taskOf("Undo failed");
    await list.tick(task);
    await list.undo(task.id);
    list.dropGone([]);
    expect(onSettled).not.toHaveBeenCalled();
  });

  test("a task sorted elsewhere is dropped rather than left struck through", async () => {
    const finish = vi.fn<Finish>(async () => ({ ok: false, code: "changed" }));
    const { list } = listOf({ finish });
    const task = taskOf("Moved elsewhere");
    await list.tick(task);
    expect(list.getSnapshot().tasks).toEqual([]);
  });
});

describe("AC-004.9 what an undo says", () => {
  test("an undo into a Later project says so, and hands the name back", async () => {
    const undoFinish = vi
      .fn<UndoFinish>()
      .mockResolvedValueOnce({ ok: true, hiddenIn: "Garden fence", leftProject: null });
    const { list } = listOf({ undoFinish });
    const task = taskOf("Hidden now");
    await list.tick(task);
    const notice = await list.undo(task.id);
    expect(notice).toEqual({ hiddenIn: "Garden fence", leftProject: null });
  });

  test("an undo that left a finished project says so", async () => {
    const undoFinish = vi
      .fn<UndoFinish>()
      .mockResolvedValueOnce({ ok: true, hiddenIn: null, leftProject: "Garden fence" });
    const { list } = listOf({ undoFinish });
    const task = taskOf("Left behind");
    await list.tick(task);
    const notice = await list.undo(task.id);
    expect(notice).toEqual({ hiddenIn: null, leftProject: "Garden fence" });
  });

  test("a plain undo says nothing extra", async () => {
    const { list } = listOf();
    const task = taskOf("Back as it was");
    await list.tick(task);
    expect(await list.undo(task.id)).toEqual({ hiddenIn: null, leftProject: null });
  });
});

describe("AC-004.6 a tick settling", () => {
  test("settles when the five seconds run out, with the task it was", async () => {
    const onSettled = vi.fn<(task: ReadyItem) => void>();
    const { list } = listOf({ onSettled });
    const task = taskOf("Last step");
    await list.tick(task);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(onSettled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onSettled).toHaveBeenCalledTimes(1);
    expect(onSettled.mock.calls[0]?.[0].id).toBe(task.id);
  });

  test("a slow save settles as soon as its answer arrives, because the time had passed", async () => {
    const answer = deferred<TickOutcome>();
    const finish = vi.fn<Finish>(() => answer.promise);
    const onSettled = vi.fn<(task: ReadyItem) => void>();
    const { list } = listOf({ finish, onSettled });
    const task = taskOf("Slow save");
    const ticked = list.tick(task);
    await vi.advanceTimersByTimeAsync(6_000);
    expect(onSettled).not.toHaveBeenCalled();
    answer.resolve({ ok: true });
    await ticked;
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  test("undo, leaving Ready and a failed save never settle", async () => {
    const onSettled = vi.fn<(task: ReadyItem) => void>();
    const undone = listOf({ onSettled }).list;
    const task = taskOf("Undo me");
    await undone.tick(task);
    await undone.undo(task.id);
    expect(onSettled).not.toHaveBeenCalled();

    const left = listOf({ onSettled }).list;
    const leaving = taskOf("Leave me");
    await left.tick(leaving);
    left.leave();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(onSettled).not.toHaveBeenCalled();

    const finish = vi.fn<Finish>(async () => ({ ok: false, code: "failed" }));
    const failed = listOf({ finish, onSettled }).list;
    await failed.tick(taskOf("Save me"));
    await vi.advanceTimersByTimeAsync(6_000);
    expect(onSettled).not.toHaveBeenCalled();
  });

  test("a hold delays the settle until it is released", async () => {
    const onSettled = vi.fn<(task: ReadyItem) => void>();
    const { list } = listOf({ onSettled });
    const task = taskOf("Hold the undo");
    await list.tick(task);
    list.hold(task.id, "focus", true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onSettled).not.toHaveBeenCalled();
    list.hold(task.id, "focus", false);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });
});
