import { useSyncExternalStore } from "react";
import { uuidv7 } from "uuidv7";
import { isComingBack } from "../../shared/dates.ts";
import { compareReady } from "../../shared/ready.ts";
import { queryClient } from "./query-client.ts";
import { refreshAfterChange } from "./refresh.ts";
import { pageAccountNow } from "./session.ts";
import {
  createSortSession,
  type MoveOutcome,
  type SortOutcome,
  type SortSnapshot,
  type UndoSortOutcome,
} from "./sort-session.ts";
import { moveTask, type ReadyItem, sortTask, type ThoughtItem, undoSortTask } from "./tasks.ts";
import { todayNow } from "./today.ts";

function unsortedKey(accountId: string) {
  return ["tasks", "unsorted", accountId] as const;
}

function readyKey(accountId: string) {
  return ["tasks", "ready", accountId] as const;
}

function sortOutcomeOf(answer: Awaited<ReturnType<typeof sortTask>>): SortOutcome {
  if (answer.ok) return { kind: "saved", task: answer.data };
  if (answer.status === 404 && answer.code === "place_not_found") {
    return { kind: "place_not_found" };
  }
  if (answer.status === 409 && answer.code === "project_not_active") {
    return { kind: "project_gone" };
  }
  if (answer.status === 404) {
    return answer.code === "project_not_found" ? { kind: "project_gone" } : { kind: "not_found" };
  }
  if (answer.status === 409 && answer.code === "already_sorted") return { kind: "already_sorted" };
  if (answer.status === 422 && answer.fields?.["note"] === "too_long") {
    return { kind: "note_too_long" };
  }
  if (answer.status === 422) {
    return {
      kind: "invalid",
      fields: {
        ...(answer.fields?.["words"]
          ? { words: answer.fields["words"] as "missing" | "too_long" }
          : {}),
        ...(answer.fields?.["placeId"] ? { placeId: "missing" as const } : {}),
        ...(answer.fields?.["withWhom"]
          ? { withWhom: answer.fields["withWhom"] as "missing" | "too_long" }
          : {}),
        ...(answer.fields?.["projectName"]
          ? { projectName: answer.fields["projectName"] as "missing" | "too_long" }
          : {}),
      },
    };
  }
  return { kind: "failed" };
}

function undoOutcomeOf(answer: Awaited<ReturnType<typeof undoSortTask>>): UndoSortOutcome {
  if (answer.ok) {
    return {
      kind: "saved",
      task: answer.data,
      project: answer.data.project,
      projectKept: answer.data.projectKept,
    };
  }
  if (answer.status === 409) return { kind: "changed" };
  if (answer.status === 404) return { kind: "not_found" };
  return { kind: "failed" };
}

const session = createSortSession({
  now: () => new Date(),
  today: () => todayNow(),
  makeId: () => uuidv7(),
  async sort(input) {
    const answer = await sortTask(input);
    const outcome = sortOutcomeOf(answer);
    const accountId = pageAccountNow()?.id;
    if (accountId) {
      const looseKey = unsortedKey(accountId);
      const ready = readyKey(accountId);
      if (outcome.kind === "saved") {
        void queryClient.cancelQueries({ queryKey: looseKey });
        void queryClient.cancelQueries({ queryKey: ready });
        queryClient.setQueryData<ThoughtItem[]>(looseKey, (list) =>
          list ? list.filter((thought) => thought.id !== outcome.task.id) : list,
        );
        if ("state" in outcome.task && outcome.task.state === "with_others") {
          void queryClient.invalidateQueries({ queryKey: ["tasks", "with_others", accountId] });
          void queryClient.invalidateQueries({ queryKey: ["tasks", "counts", accountId] });
        } else {
          const readyTask = outcome.task as ReadyItem;
          // AC-005.3: a task filed with a day ahead is out of sight, so the cache must not show it.
          const waiting = isComingBack(
            { state: "ready", bringBackOn: readyTask.bringBackOn },
            todayNow(),
          );
          queryClient.setQueryData<ReadyItem[]>(ready, (list) => {
            if (!list) return list;
            if (waiting) return list.filter((task) => task.id !== readyTask.id);
            if (list.some((task) => task.id === readyTask.id)) return list;
            return [...list, readyTask].sort(compareReady);
          });
        }
        void refreshAfterChange(queryClient, accountId);
      } else if (outcome.kind === "already_sorted" || outcome.kind === "not_found") {
        // The server proved it is no longer a loose end, so the list and its count drop it now.
        void queryClient.cancelQueries({ queryKey: looseKey });
        queryClient.setQueryData<ThoughtItem[]>(looseKey, (list) =>
          list ? list.filter((thought) => thought.id !== input.id) : list,
        );
        void refreshAfterChange(queryClient, accountId);
      }
    }
    return outcome;
  },
  async undoSort(input) {
    const answer = await undoSortTask(input);
    const outcome = undoOutcomeOf(answer);
    const accountId = pageAccountNow()?.id;
    if (outcome.kind === "saved" && accountId) {
      const looseKey = unsortedKey(accountId);
      const ready = readyKey(accountId);
      void queryClient.cancelQueries({ queryKey: looseKey });
      void queryClient.cancelQueries({ queryKey: ready });
      queryClient.setQueryData<ReadyItem[]>(ready, (list) =>
        list ? list.filter((task) => task.id !== input.id) : list,
      );
      // The loose end's old position comes back with the fresh list, by its caught moment.
      void refreshAfterChange(queryClient, accountId);
    }
    return outcome;
  },
  async move(input) {
    const answer = await moveTask(input);
    let outcome: MoveOutcome;
    if (answer.ok) outcome = { kind: "saved" };
    else if (answer.code === "place_not_found") outcome = { kind: "place_not_found" };
    else if (answer.code === "project_not_active" || answer.code === "project_not_found") {
      outcome = { kind: "project_gone" };
    } else if (answer.code === "not_found") outcome = { kind: "not_found" };
    else if (answer.code === "wrong_state") outcome = { kind: "wrong_state" };
    else if (answer.code === "invalid" && answer.fields) {
      outcome = {
        kind: "invalid",
        fields: {
          ...(answer.fields["words"]
            ? { words: answer.fields["words"] as "missing" | "too_long" }
            : {}),
          ...(answer.fields["placeId"] ? { placeId: "missing" as const } : {}),
          ...(answer.fields["withWhom"]
            ? { withWhom: answer.fields["withWhom"] as "missing" | "too_long" }
            : {}),
          ...(answer.fields["projectName"]
            ? { projectName: answer.fields["projectName"] as "missing" | "too_long" }
            : {}),
        },
      };
    } else outcome = { kind: "failed" };
    if (outcome.kind === "saved") {
      const accountId = pageAccountNow()?.id;
      if (accountId) void refreshAfterChange(queryClient, accountId);
    }
    return outcome;
  },
});

let owner: string | null = null;

/** AC-002.6: the one sort session for this tab. Sign-in replaces the screen; the card survives. */
export const sorting = {
  getSnapshot: (): SortSnapshot => session.getSnapshot(),
  subscribe: session.subscribe,
  sync: session.sync,
  setWords: session.setWords,
  setMode: session.setMode,
  setWithWhom: session.setWithWhom,
  choosePlace: session.choosePlace,
  chooseProject: session.chooseProject,
  chooseNewProject: session.chooseNewProject,
  setProjectName: session.setProjectName,
  setDatesOpen: session.setDatesOpen,
  setDue: session.setDue,
  setBringBack: session.setBringBack,
  dueBlur: session.dueBlur,
  removeDue: session.removeDue,
  removeBringBack: session.removeBringBack,
  file: session.file,
  retryFile: session.retryFile,
  retry: session.retry,
  quick: session.quick,
  skip: session.skip,
  sortMore: session.sortMore,
  sortRest: session.sortRest,
  useOriginalWords: session.useOriginalWords,
  clearPlacesOutOfDate: session.clearPlacesOutOfDate,
  undo: session.undo,
  close: session.close,
  resumeFor(accountId: string): void {
    if (owner !== null && owner !== accountId) session.clear();
    owner = accountId;
  },
  discard(): void {
    session.clear();
    owner = null;
  },
};

export function useSorting(): SortSnapshot {
  return useSyncExternalStore(sorting.subscribe, sorting.getSnapshot, sorting.getSnapshot);
}
