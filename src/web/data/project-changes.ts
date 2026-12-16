import type { QueryClient } from "@tanstack/react-query";
import { uuidv7 } from "uuidv7";
import type { MovedProject, ProjectState, ProjectView, RestoreProjectResult } from "./projects.ts";
import { addStep, createProject, editProject, moveProject, restoreProject } from "./projects.ts";
import { queryClient } from "./query-client.ts";
import { refreshAfterChange } from "./refresh.ts";
import type { Answer } from "./request.ts";
import { pageAccountNow } from "./session.ts";
import type { TaskDetail } from "./tasks.ts";

type CreateInput = { id: string; name: string; doneWhen?: string };
type EditInput = { id: string; name?: string; doneWhen?: string };
type MoveInput = {
  id: string;
  from: ProjectState;
  to: ProjectState;
  tasks?: "finish" | "keep" | "delete";
};
type RestoreInput = { id: string };
type StepInput = {
  projectId: string;
  id: string;
  words: string;
  placeId?: string;
  withWhom?: string;
};

export type ProjectChanges = {
  create: (input: CreateInput) => Promise<Answer<ProjectView>>;
  edit: (input: EditInput) => Promise<Answer<ProjectView>>;
  move: (input: MoveInput) => Promise<Answer<MovedProject>>;
  restore: (input: RestoreInput) => Promise<Answer<RestoreProjectResult>>;
  addStep: (input: StepInput) => Promise<Answer<TaskDetail>>;
  hasChanges: () => boolean;
  forget: () => void;
};

/** A save that fails this way is worth retrying with the same change ID. */
function keepForRetry(answer: { ok: boolean; status?: number }): boolean {
  return !answer.ok && (answer.status === 0 || (answer.status ?? 0) >= 500);
}

/**
 * AC-004.12: one save at a time for each project and choice. A retry keeps its change ID, so
 * pressing twice, or trying again, does it once. The key includes the target and the choice,
 * because finishing and keeping are different changes.
 */
export function createProjectChanges({
  accountId,
  client,
  makeId,
  create,
  edit,
  move,
  restore,
  addStep,
}: {
  accountId: () => string | null;
  client: QueryClient;
  makeId: () => string;
  create: (input: CreateInput & { changeId: string }) => Promise<Answer<ProjectView>>;
  edit: (input: EditInput & { changeId: string }) => Promise<Answer<ProjectView>>;
  move: (input: MoveInput & { changeId: string }) => Promise<Answer<MovedProject>>;
  restore: (input: RestoreInput & { changeId: string }) => Promise<Answer<RestoreProjectResult>>;
  addStep: (input: StepInput & { changeId: string }) => Promise<Answer<TaskDetail>>;
}): ProjectChanges {
  const changeIds = new Map<string, string>();
  const running = new Map<string, Promise<unknown>>();

  async function run<T>(
    key: string,
    send: (changeId: string) => Promise<Answer<T>>,
  ): Promise<Answer<T>> {
    if (running.has(key)) return running.get(key) as Promise<Answer<T>>;

    const changeId = changeIds.get(key) ?? makeId();
    changeIds.set(key, changeId);
    const promise = (async () => {
      const answer = await send(changeId);
      if (answer.ok) {
        changeIds.delete(key);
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
    create(input) {
      return run(`create:${input.id}`, (changeId) => create({ ...input, changeId }));
    },
    edit(input) {
      return run(`edit:${input.id}`, (changeId) => edit({ ...input, changeId }));
    },
    move(input) {
      const choice = input.tasks ?? "none";
      return run(`move:${input.id}:${input.from}:${input.to}:${choice}`, (changeId) =>
        move({ ...input, changeId }),
      );
    },
    restore(input) {
      return run(`restore:${input.id}`, (changeId) => restore({ ...input, changeId }));
    },
    addStep(input) {
      return run(`step:${input.projectId}:${input.id}`, (changeId) =>
        addStep({ ...input, changeId }),
      );
    },
    hasChanges() {
      return changeIds.size > 0 || running.size > 0;
    },
    forget() {
      changeIds.clear();
      running.clear();
    },
  };
}

export const projectChanges = createProjectChanges({
  accountId: () => pageAccountNow()?.id ?? null,
  client: queryClient,
  makeId: () => uuidv7(),
  create: createProject,
  edit: editProject,
  move: moveProject,
  restore: restoreProject,
  addStep,
});
