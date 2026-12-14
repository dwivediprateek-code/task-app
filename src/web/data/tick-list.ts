import type { ReadyItem } from "./tasks.ts";

/** AC-004.9: an undo may leave the task hidden in a Later project, or out of a finished one. */
export type TickNotice = { hiddenIn: string | null; leftProject: string | null };

export type TickOutcome =
  | ({ ok: true } & Partial<TickNotice>)
  | { ok: false; code: "failed" | "changed" | "not_found" };

export type TickStatus = "saving" | "ticked" | "not-saved" | "undoing";

export type TickedTask = {
  task: ReadyItem;
  status: TickStatus;
  /** Which try "Try again" repeats. */
  retry: "finish" | "undo";
  /** True while the pointer or keyboard focus is on Undo. */
  paused: boolean;
};

export type TickSnapshot = { tasks: readonly TickedTask[] };

export type TickList = {
  getSnapshot: () => TickSnapshot;
  subscribe: (listener: () => void) => () => void;
  /** AC-002.9: the task stays struck through while the save and its 5 seconds pass. */
  tick: (task: ReadyItem) => Promise<void>;
  /** Unticking the box and pressing Undo are the same. During a save, it waits for the answer. */
  undo: (id: string) => Promise<TickNotice | null>;
  retry: (id: string) => Promise<TickNotice | null>;
  /** The 5 seconds wait while the keyboard focus or the mouse pointer is on Undo (D-061). */
  hold: (id: string, reason: string, held: boolean) => void;
  /** Leaving Ready ends the chance to undo, but a save in flight carries on. */
  leave: () => void;
  /** A fresh list without the task means its save worked, so it goes without a second thought. */
  dropGone: (ids: readonly string[]) => void;
  /** Another account, or signing out: nothing from this account may stay on screen. */
  clear: () => void;
};

type Internal = {
  task: ReadyItem;
  status: TickStatus;
  retry: "finish" | "undo";
  finishChangeId: string;
  undoChangeId: string | null;
  finishAt: number;
  holds: Set<string>;
  /** An untick pressed while the save was still in flight. */
  undoAfterSave: boolean;
};

/**
 * AC-002.9: each tick has its own five seconds. The clock, ID maker and requests are passed in,
 * so this runs without a browser and is tested with a fake clock.
 */
export function createTickList({
  now,
  makeId,
  finish,
  undoFinish,
  onSaved,
  onUndone,
  onSettled,
}: {
  now: () => Date;
  makeId: () => string;
  finish: (taskId: string, changeId: string) => Promise<TickOutcome>;
  undoFinish: (taskId: string, changeId: string, undoes: string) => Promise<TickOutcome>;
  onSaved?: (task: ReadyItem) => void;
  onUndone?: (task: ReadyItem, notice: TickNotice) => void;
  /** AC-004.6: the five seconds ran out with Undo unused. Undo, leaving and a failed save never get here. */
  onSettled?: (task: ReadyItem) => void;
}): TickList {
  let entries: Internal[] = [];
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const listeners = new Set<() => void>();
  let snapshot: TickSnapshot = { tasks: [] };

  function notify(): void {
    snapshot = {
      tasks: entries.map((entry) => ({
        task: entry.task,
        status: entry.status,
        retry: entry.retry,
        paused: entry.holds.size > 0,
      })),
    };
    for (const listener of listeners) listener();
  }

  function find(id: string): Internal | undefined {
    return entries.find((entry) => entry.task.id === id);
  }

  function clearTimer(id: string): void {
    const timer = timers.get(id);
    if (timer !== undefined) clearTimeout(timer);
    timers.delete(id);
  }

  function remove(id: string): void {
    clearTimer(id);
    const fewer = entries.filter((entry) => entry.task.id !== id);
    if (fewer.length === entries.length) return;
    entries = fewer;
    notify();
  }

  /** AC-004.6: only the clock running out counts as settled; removing the row is the last step. */
  function settle(entry: Internal): void {
    remove(entry.task.id);
    onSettled?.(entry.task);
  }

  function schedule(entry: Internal): void {
    clearTimer(entry.task.id);
    if (entry.status !== "ticked" || entry.holds.size > 0) return;
    const left = entry.finishAt - now().getTime();
    if (left <= 0) {
      settle(entry);
      return;
    }
    timers.set(
      entry.task.id,
      setTimeout(() => expire(entry.task.id), left),
    );
  }

  function expire(id: string): void {
    const entry = find(id);
    if (entry?.status !== "ticked") return;
    if (entry.holds.size > 0) return;
    const left = entry.finishAt - now().getTime();
    if (left > 0) {
      schedule(entry);
      return;
    }
    settle(entry);
  }

  async function start(entry: Internal): Promise<void> {
    const outcome = await finish(entry.task.id, entry.finishChangeId);
    const still = find(entry.task.id);
    if (!still || still !== entry) return;
    if (outcome.ok) {
      onSaved?.(entry.task);
      still.status = "ticked";
      still.retry = "finish";
      if (still.undoAfterSave) {
        still.undoAfterSave = false;
        notify();
        await startUndo(still);
        return;
      }
      notify();
      schedule(still);
      return;
    }
    if (outcome.code === "changed" || outcome.code === "not_found") {
      // Sorted or removed elsewhere: it isn't this screen's to keep.
      remove(entry.task.id);
      return;
    }
    still.status = "not-saved";
    still.retry = "finish";
    notify();
  }

  async function startUndo(entry: Internal): Promise<TickNotice | null> {
    entry.status = "undoing";
    entry.retry = "undo";
    entry.undoChangeId ??= makeId();
    notify();
    const outcome = await undoFinish(entry.task.id, entry.undoChangeId, entry.finishChangeId);
    const still = find(entry.task.id);
    if (!still || still !== entry) return null;
    if (outcome.ok) {
      const notice = {
        hiddenIn: outcome.hiddenIn ?? null,
        leftProject: outcome.leftProject ?? null,
      };
      onUndone?.(entry.task, notice);
      remove(entry.task.id);
      return notice;
    }
    if (outcome.code === "changed" || outcome.code === "not_found") {
      // It changed on another device, so undo does nothing (AC-002.9).
      remove(entry.task.id);
      return null;
    }
    // It stays struck through, with the same words and a Try again.
    still.status = "not-saved";
    still.retry = "undo";
    notify();
    return null;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async tick(task) {
      if (find(task.id)) return;
      const entry: Internal = {
        task,
        status: "saving",
        retry: "finish",
        finishChangeId: makeId(),
        undoChangeId: null,
        finishAt: now().getTime() + 5_000,
        holds: new Set(),
        undoAfterSave: false,
      };
      entries = [...entries, entry];
      notify();
      await start(entry);
    },
    async undo(id) {
      const entry = find(id);
      if (!entry) return null;
      if (entry.status === "saving" || entry.status === "undoing") {
        entry.undoAfterSave = true;
        return null;
      }
      if (entry.status === "not-saved") {
        if (entry.retry === "finish") {
          // The tick never saved, so there is nothing on the server to undo.
          remove(id);
          return null;
        }
        return startUndo(entry);
      }
      return startUndo(entry);
    },
    async retry(id) {
      const entry = find(id);
      if (entry?.status !== "not-saved") return null;
      if (entry.retry === "finish") {
        entry.status = "saving";
        notify();
        await start(entry);
        return null;
      }
      return startUndo(entry);
    },
    hold(id, reason, held) {
      const entry = find(id);
      if (!entry) return;
      if (held) entry.holds.add(reason);
      else entry.holds.delete(reason);
      if (entry.status === "ticked") {
        if (entry.holds.size > 0) clearTimer(id);
        else schedule(entry);
      }
      notify();
    },
    leave() {
      for (const entry of entries) {
        if (entry.status === "ticked") clearTimer(entry.task.id);
      }
      const kept = entries.filter((entry) => entry.status !== "ticked");
      if (kept.length === entries.length) return;
      entries = kept;
      notify();
    },
    dropGone(ids) {
      const present = new Set(ids);
      // A tick that is already saved keeps its five seconds. A failed one that has gone from a
      // fresh list did save after all, so it goes now (design, "When a tick fails"), and it
      // settles like any other tick: its project may now need a next step (AC-004.6).
      const kept = entries.filter(
        (entry) => entry.status === "ticked" || present.has(entry.task.id),
      );
      if (kept.length === entries.length) return;
      for (const entry of entries) {
        if (!kept.includes(entry)) clearTimer(entry.task.id);
      }
      const saved = entries.filter((entry) => !kept.includes(entry) && entry.retry === "finish");
      entries = kept;
      notify();
      for (const entry of saved) onSettled?.(entry.task);
    },
    clear() {
      for (const entry of entries) clearTimer(entry.task.id);
      if (entries.length === 0) return;
      entries = [];
      notify();
    },
  };
}
