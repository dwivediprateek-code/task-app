import { z } from "zod";
import { request } from "./request.ts";
import { pageAccountNow } from "./session.ts";

export const thoughtItem = z.object({ id: z.string(), words: z.string(), hasNote: z.boolean() });
export type ThoughtItem = z.infer<typeof thoughtItem>;

const thoughtList = z.array(thoughtItem);
const thoughtDetail = z.object({ id: z.string(), words: z.string(), note: z.string() });
export type ThoughtDetail = z.infer<typeof thoughtDetail>;

function accountHeader(): string | null {
  return pageAccountNow()?.id ?? null;
}

export function listUnsorted(signal?: AbortSignal) {
  return request("/api/tasks?state=unsorted", thoughtList, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

/** AC-001.5 and AC-001.7: the ID is made here, so trying again can't make a second task. */
export function catchThought(thought: { id: string; words: string; note: string }) {
  return request("/api/tasks", thoughtItem, {
    method: "POST",
    body: thought,
    account: accountHeader(),
  });
}

export function getThought(id: string, signal?: AbortSignal) {
  return request(`/api/tasks/${encodeURIComponent(id)}`, thoughtDetail, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export const readyItem = z.object({
  id: z.string(),
  words: z.string(),
  placeId: z.string(),
  readySince: z.string(),
  /** AC-004.2: Ready shows a task's project under its words. */
  projectId: z.string().nullable(),
  projectName: z.string().nullable(),
  /** AC-005.1: a due date, which also decides the order. */
  dueOn: z.string().nullable(),
  /** AC-005.3: the day it waits for, or null when that day has come. */
  bringBackOn: z.string().nullable(),
});
export type ReadyItem = z.infer<typeof readyItem>;

/** AC-004.9: a state change may say where the task went, or what it left behind. */
export const readyAnswer = readyItem.extend({
  hiddenIn: z.string().nullable(),
  leftProject: z.string().nullable(),
});
export type ReadyAnswer = z.infer<typeof readyAnswer>;

export function listReady(signal?: AbortSignal) {
  return request("/api/tasks?state=ready", z.array(readyItem), {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export function finishTask(id: string, changeId: string) {
  return request(`/api/tasks/${encodeURIComponent(id)}/done`, z.object({ id: z.string() }), {
    method: "POST",
    body: { changeId },
    account: accountHeader(),
  });
}

export function undoFinish(id: string, changeId: string, undoes: string) {
  return request(`/api/tasks/${encodeURIComponent(id)}/undo-done`, readyAnswer, {
    method: "POST",
    body: { changeId, undoes },
    account: accountHeader(),
  });
}

export const withOthersCard = z.object({
  state: z.literal("with_others"),
  id: z.string(),
  words: z.string(),
  placeId: z.null(),
  readySince: z.null(),
  withWhom: z.string(),
  handedOverOn: z.string(),
  projectId: z.string().nullable(),
  projectName: z.string().nullable(),
  dueOn: z.string().nullable(),
  bringBackOn: z.string().nullable(),
});
export type WithOthersCard = z.infer<typeof withOthersCard>;

/** AC-004.4: a card may join an existing project or make one from its words. */
export type CardProject = { id: string; name?: string };

export function sortTask(input: {
  id: string;
  changeId: string;
  words: string;
  placeId?: string;
  withWhom?: string;
  project?: CardProject;
  dueOn?: string | null;
  bringBackOn?: string | null;
}) {
  return request(`/api/tasks/${encodeURIComponent(input.id)}/sort`, readyItem.or(withOthersCard), {
    method: "POST",
    body: {
      changeId: input.changeId,
      words: input.words,
      ...(input.placeId === undefined ? {} : { placeId: input.placeId }),
      ...(input.withWhom === undefined ? {} : { withWhom: input.withWhom }),
      ...(input.project === undefined ? {} : { project: input.project }),
      ...(input.dueOn === undefined ? {} : { dueOn: input.dueOn }),
      ...(input.bringBackOn === undefined ? {} : { bringBackOn: input.bringBackOn }),
    },
    account: accountHeader(),
  });
}

export const undoCardResult = z.object({
  id: z.string(),
  words: z.string(),
  /** AC-004.4: the project the card made, if it is still there. */
  project: z.object({ id: z.string(), name: z.string() }).nullable(),
  projectKept: z.boolean(),
});
export type UndoCardResult = z.infer<typeof undoCardResult>;

export function undoSortTask(input: { id: string; changeId: string; undoes: string }) {
  return request(`/api/tasks/${encodeURIComponent(input.id)}/undo-card`, undoCardResult, {
    method: "POST",
    body: { changeId: input.changeId, undoes: input.undoes },
    account: accountHeader(),
  });
}

export const taskState = z.enum(["unsorted", "ready", "with_others", "later", "done", "trashed"]);
export type TaskState = z.infer<typeof taskState>;

export const listItem = z.object({
  /** AC-004.10: Later, Done and Trash hold projects among their tasks. */
  kind: z.enum(["task", "project"]),
  id: z.string(),
  lastChangeId: z.string().nullable(),
  words: z.string(),
  placeId: z.string().nullable(),
  withWhom: z.string().nullable(),
  handedOverOn: z.string().nullable(),
  doneAt: z.string().nullable(),
  trashedAt: z.string().nullable(),
  daysLeft: z.number().nullable(),
  projectId: z.string().nullable(),
  projectName: z.string().nullable(),
  /** AC-005.6: the dates it carries, so a list can say them. */
  dueOn: z.string().nullable(),
  bringBackOn: z.string().nullable(),
  trashedWithProject: z.boolean(),
});
export type ListItem = z.infer<typeof listItem>;

export const countsResult = z.object({
  unsorted: z.number(),
  withOthers: z.number(),
  later: z.number(),
  comingBack: z.number(),
  done: z.number(),
  trashed: z.number(),
});
export type Counts = z.infer<typeof countsResult>;

export const movedTask = z.object({
  id: z.string(),
  state: taskState,
  words: z.string(),
  placeId: z.string().nullable(),
  readySince: z.string().nullable(),
  withWhom: z.string().nullable(),
  handedOverOn: z.string().nullable(),
  doneAt: z.string().nullable(),
  trashedAt: z.string().nullable(),
  projectId: z.string().nullable(),
  projectName: z.string().nullable(),
  dueOn: z.string().nullable(),
  bringBackOn: z.string().nullable(),
});
export type MovedTask = z.infer<typeof movedTask>;

/** AC-004.9: a move or reopen may say what the task left, or that it is hidden for now. */
export const movedAnswer = movedTask.extend({
  hiddenIn: z.string().nullable(),
  leftProject: z.string().nullable(),
  /** AC-005.8: a bring back day taken away by going to Ready or to someone. */
  droppedBringBackOn: z.string().nullable(),
});
export type MovedAnswer = z.infer<typeof movedAnswer>;

export const taskDetail = z.object({
  id: z.string(),
  words: z.string(),
  note: z.string(),
  state: taskState,
  placeId: z.string().nullable(),
  withWhom: z.string().nullable(),
  handedOverOn: z.string().nullable(),
  readySince: z.string().nullable(),
  doneAt: z.string().nullable(),
  trashedAt: z.string().nullable(),
  lastChangeId: z.string().nullable(),
  /** AC-004.11: the project it is in, and its name, both null for a task in none. */
  projectId: z.string().nullable(),
  projectName: z.string().nullable(),
  /** AC-005.6: its dates, if any. A Ready task whose day has come says none. */
  dueOn: z.string().nullable(),
  bringBackOn: z.string().nullable(),
});
export type TaskDetail = z.infer<typeof taskDetail>;

/** AC-005.7: a save may take a bring back day away because the due date moved before it. */
export const editedTask = taskDetail.extend({
  droppedBringBackOn: z.string().nullable(),
});
export type EditedTask = z.infer<typeof editedTask>;

export const restoreResult = z.object({
  ok: z.literal(true),
  task: movedTask,
  placeReplaced: z.boolean(),
  hiddenIn: z.string().nullable(),
  leftProject: z.string().nullable(),
  /** AC-005.8: the day it waits for, if it is coming back. */
  comingBackOn: z.string().nullable(),
  /** AC-005.8: its day had come, so Trash put it in Unsorted instead. */
  returned: z.boolean(),
});
export type RestoreResult = z.infer<typeof restoreResult>;

export type ListState = "with_others" | "later" | "done" | "trashed";

/** AC-005.5: everything waiting for a day, with where each will return. */
export const comingBackItem = listItem.extend({ state: z.enum(["ready", "later"]) });
export type ComingBackItem = z.infer<typeof comingBackItem>;

export function listState(state: ListState, signal?: AbortSignal) {
  return request(`/api/tasks?state=${state}`, z.array(listItem), {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export function listComingBack(signal?: AbortSignal) {
  return request("/api/tasks?state=coming_back", z.array(comingBackItem), {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export function getCounts(signal?: AbortSignal) {
  return request("/api/tasks/counts", countsResult, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export function getTaskDetail(id: string, signal?: AbortSignal) {
  return request(`/api/tasks/${encodeURIComponent(id)}`, taskDetail, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export function moveTask(input: {
  id: string;
  changeId: string;
  to: "ready" | "with_others" | "later" | "done" | "trashed";
  openedAs?: TaskState;
  words?: string;
  placeId?: string;
  withWhom?: string;
  project?: CardProject;
  dueOn?: string | null;
  bringBackOn?: string | null;
}) {
  return request(`/api/tasks/${encodeURIComponent(input.id)}/move`, movedAnswer, {
    method: "POST",
    body: {
      changeId: input.changeId,
      to: input.to,
      ...(input.words === undefined ? {} : { words: input.words }),
      ...(input.placeId === undefined ? {} : { placeId: input.placeId }),
      ...(input.withWhom === undefined ? {} : { withWhom: input.withWhom }),
      ...(input.project === undefined ? {} : { project: input.project }),
      ...(input.dueOn === undefined ? {} : { dueOn: input.dueOn }),
      ...(input.bringBackOn === undefined ? {} : { bringBackOn: input.bringBackOn }),
      ...(input.openedAs === undefined ? {} : { openedAs: input.openedAs }),
    },
    account: accountHeader(),
  });
}

export function restoreTask(input: { id: string; changeId: string; undoes: string }) {
  return request(`/api/tasks/${encodeURIComponent(input.id)}/restore`, restoreResult, {
    method: "POST",
    body: { changeId: input.changeId, undoes: input.undoes },
    account: accountHeader(),
  });
}

export function editTask(input: {
  id: string;
  changeId: string;
  words?: string;
  note?: string;
  placeId?: string | null;
  projectId?: string | null;
  dueOn?: string | null;
  bringBackOn?: string | null;
  openedAs?: TaskState;
}) {
  return request(`/api/tasks/${encodeURIComponent(input.id)}`, editedTask, {
    method: "PATCH",
    body: {
      changeId: input.changeId,
      ...(input.words === undefined ? {} : { words: input.words }),
      ...(input.note === undefined ? {} : { note: input.note }),
      ...(input.placeId === undefined ? {} : { placeId: input.placeId }),
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(input.dueOn === undefined ? {} : { dueOn: input.dueOn }),
      ...(input.bringBackOn === undefined ? {} : { bringBackOn: input.bringBackOn }),
      ...(input.openedAs === undefined ? {} : { openedAs: input.openedAs }),
    },
    account: accountHeader(),
  });
}
