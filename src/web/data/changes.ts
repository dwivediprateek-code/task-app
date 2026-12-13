import type { QueryClient } from "@tanstack/react-query";
import { uuidv7 } from "uuidv7";
import { queryClient } from "./query-client.ts";
import type { Answer } from "./request.ts";
import { pageAccountNow } from "./session.ts";
import {
  editTask,
  type MovedTask,
  moveTask,
  type RestoreResult,
  restoreTask,
  type TaskDetail,
} from "./tasks.ts";

type MoveTo = "ready" | "with_others" | "later" | "done" | "trashed";

type MoveInput = {
  id: string;
  to: MoveTo;
  words?: string;
  placeId?: string;
  withWhom?: string;
};
type RestoreInput = { id: string; undoes: string };
type EditInput = { id: string; words?: string; note?: string; placeId?: string | null };

export type TaskChanges = {
  move: (input: MoveInput) => Promise<Answer<MovedTask>>;
  restore: (input: RestoreInput) => Promise<Answer<RestoreResult>>;
  edit: (input: EditInput) => Promise<Answer<TaskDetail>>;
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
  move: (input: MoveInput & { changeId: string }) => Promise<Answer<MovedTask>>;
  restore: (input: RestoreInput & { changeId: string }) => Promise<Answer<RestoreResult>>;
  edit: (input: EditInput & { changeId: string }) => Promise<Answer<TaskDetail>>;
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
        await refresh();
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

  async function refresh(): Promise<void> {
    const account = accountId();
    if (!account) return;
    // A list answer that started before this save must not bring the old row back.
    await client.cancelQueries({ queryKey: ["tasks"] });
    await client.invalidateQueries({ queryKey: ["tasks"] });
    await client.invalidateQueries({ queryKey: ["task", account] });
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
          client.setQueryData(["task", account, input.id], answer.task);
        },
      );
    },
    edit(input) {
      return run(
        "edit",
        input.id,
        (changeId) => edit({ ...input, changeId }),
        (answer) => {
          const account = accountId();
          if (!account) return;
          client.setQueryData(["task", account, input.id], answer);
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
