import { useSyncExternalStore } from "react";
import { uuidv7 } from "uuidv7";
import { compareReady } from "../../shared/ready.ts";
import { queryClient } from "./query-client.ts";
import { refreshAfterChange } from "./refresh.ts";
import { pageAccountNow } from "./session.ts";
import { finishTask, type ReadyItem, undoFinish } from "./tasks.ts";
import { createTickList, type TickOutcome, type TickSnapshot } from "./tick-list.ts";
import { whatsNext } from "./whats-next.ts";

function readyKey(accountId: string) {
  return ["tasks", "ready", accountId] as const;
}

function outcomeOf(
  answer: { ok: true; data: object } | { ok: false; status: number; code: string },
): TickOutcome {
  if (answer.ok) {
    const said = answer.data as { hiddenIn?: string | null; leftProject?: string | null };
    return { ok: true, hiddenIn: said.hiddenIn ?? null, leftProject: said.leftProject ?? null };
  }
  if (answer.code === "changed") return { ok: false, code: "changed" };
  if (answer.status === 404 || answer.code === "not_found") return { ok: false, code: "not_found" };
  return { ok: false, code: "failed" };
}

/**
 * One tick list for this tab. A saved tick leaves the cached Ready list at once, so an answer
 * that started earlier can't bring it back (design, "After a save").
 */
const list = createTickList({
  now: () => new Date(),
  makeId: () => uuidv7(),
  async finish(id, changeId) {
    return outcomeOf(await finishTask(id, changeId));
  },
  async undoFinish(id, changeId, undoes) {
    return outcomeOf(await undoFinish(id, changeId, undoes));
  },
  onSaved(task) {
    const accountId = pageAccountNow()?.id;
    if (!accountId) return;
    const key = readyKey(accountId);
    void queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<ReadyItem[]>(key, (ready) =>
      ready ? ready.filter((item) => item.id !== task.id) : ready,
    );
    void refreshAfterChange(queryClient, accountId);
  },
  onUndone(task, notice) {
    const accountId = pageAccountNow()?.id;
    if (!accountId) return;
    // AC-004.9: a task whose project moved to Later, or finished, is not in Ready, so it must
    // not be put back into the cached list even for a moment.
    if (!notice.hiddenIn && !notice.leftProject) {
      const key = readyKey(accountId);
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<ReadyItem[]>(key, (ready) => {
        if (!ready) return ready;
        if (ready.some((item) => item.id === task.id)) return ready;
        return [...ready, task].sort(compareReady);
      });
    }
    void refreshAfterChange(queryClient, accountId);
  },
  onSettled(task) {
    if (!task.projectId) return;
    // AC-004.6: another ticked task of the project keeps its Undo, so let that one settle last.
    const otherTicked = list
      .getSnapshot()
      .tasks.some(
        (entry) =>
          entry.status === "ticked" &&
          entry.task.id !== task.id &&
          entry.task.projectId === task.projectId,
      );
    if (otherTicked) return;
    void whatsNext.settled(task, false);
  },
});

let owner: string | null = null;

export const ticking = {
  getSnapshot: (): TickSnapshot => list.getSnapshot(),
  subscribe: list.subscribe,
  tick: list.tick,
  undo: list.undo,
  retry: list.retry,
  hold: list.hold,
  leave: list.leave,
  dropGone: list.dropGone,
  /** AC-001.12 and the design: the same account carries on; another empties it. */
  resumeFor(accountId: string): void {
    if (owner !== null && owner !== accountId) list.clear();
    owner = accountId;
  },
  discard(): void {
    list.clear();
    owner = null;
  },
};

/** Every Ready screen sees the same ticked tasks. */
export function useTicked(): TickSnapshot {
  return useSyncExternalStore(ticking.subscribe, ticking.getSnapshot, ticking.getSnapshot);
}
