import type { QueryClient } from "@tanstack/react-query";
import { uuidv7 } from "uuidv7";
import { queryClient } from "./query-client.ts";
import { refreshAfterChange } from "./refresh.ts";
import type { Answer } from "./request.ts";
import { pageAccountNow } from "./session.ts";
import {
  type EditedTask,
  editTask,
  type MovedAnswer,
  moveTask,
  type RestoreResult,
  restoreTask,
} from "./tasks.ts";

type MoveTo = "ready" | "with_others" | "later" | "done" | "trashed";

type MoveInput = {
  id: string;
  to: MoveTo;
  openedAs?: "unsorted" | "ready" | "with_others" | "later" | "done" | "trashed";
  words?: string;
  placeId?: string;
  withWhom?: string;
};
type RestoreInput = { id: string; undoes: string };
type EditInput = {
  id: string;
  words?: string;
  note?: string;
  placeId?: string | null;
  projectId?: string | null;
  dueOn?: string | null;
  bringBackOn?: string | null;
  openedAs?: "unsorted" | "ready" | "with_others" | "later" | "done" | "trashed";
};

export type TaskChanges = {
  move: (input: MoveInput) => Promise<Answer<MovedAnswer>>;
  restore: (input: RestoreInput) => Promise<Answer<RestoreResult>>;
  edit: (input: EditInput) => Promise<Answer<EditedTask>>;
  /** AC-010.10: a retry ID kept or a save in flight keeps the tab busy for an update. */
  hasChanges: () => boolean;
  forget: () => void;
};

/** A save that fails this way is worth retrying with the same change ID. */
function keepForRetry(answer: { ok: boolean; status?: number }): boolean {
  return !answer.ok && (answer.status === 0 || (answer.status ?? 0) >= 500);
}

export function createTaskChanges({
  accountId,
  client,
  makeId,
  move,
  restore,
  edit,
}: {
  accountId: () => string | null;
  client: QueryClient;
  makeId: () => string;
  move: (input: MoveInput & { changeId: string }) => Promise<Answer<MovedAnswer>>;
  restore: (input: RestoreInput & { changeId: string }) => Promise<Answer<RestoreResult>>;
  edit: (input: EditInput & { changeId: string }) => Promise<Answer<EditedTask>>;
}): TaskChanges {
  const changeIds = new Map<string, string>();
  const running = new Map<string, Promise<unknown>>();

  async function run<T>(
    operation: string,
    taskId: string,
    send: (changeId: string) => Promise<Answer<T>>,
    saved: (answer: T) => void,
  ): Promise<Answer<T>> {
    const key = `${operation}:${taskId}`;
    if (running.has(key)) return running.get(key) as Promise<Answer<T>>;

    const changeId = changeIds.get(key) ?? makeId();
    changeIds.set(key, changeId);
    const promise = (async () => {
      const answer = await send(changeId);
      if (answer.ok) {
        changeIds.delete(key);
        saved(answer.data);
        const account = accountId();
        if (account) await refreshAfterChange(client, account);
      } else if (!keepForRetry(answer)) {
        changeIds.delete(key);
      }
      return answer;
    })();
    running.set(key, promise);
    try {
      return await promise;
    } finally {
      running.delete(key);
    }
  }

  return {
    move(input) {
      return run(
        "move",
        input.id,
        (changeId) => move({ ...input, changeId }),
        () => undefined,
      );
    },
    restore(input) {
      return run(
        "restore",
        input.id,
        (changeId) => restore({ ...input, changeId }),
        (answer) => {
          const account = accountId();
          if (!account) return;
          client.setQueryData(["task", account, input.id], (old: unknown) =>
            old && typeof old === "object" ? { ...old, ...answer.task } : answer.task,
          );
        },
      );
    },
    hasChanges() {
      return changeIds.size > 0 || running.size > 0;
    },
    edit(input) {
      return run(
        "edit",
        input.id,
        (changeId) => edit({ ...input, changeId }),
        (answer) => {
          const account = accountId();
          if (!account) return;
          const { droppedBringBackOn: _dropped, ...task } = answer;
          client.setQueryData(["task", account, input.id], task);
        },
      );
    },
    forget() {
      changeIds.clear();
      running.clear();
    },
  };
}

export const taskChanges = createTaskChanges({
  accountId: () => pageAccountNow()?.id ?? null,
  client: queryClient,
  makeId: () => uuidv7(),
  move: moveTask,
  restore: restoreTask,
  edit: editTask,
});
