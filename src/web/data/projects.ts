import { z } from "zod";
import { request } from "./request.ts";
import { pageAccountNow } from "./session.ts";
import { taskDetail } from "./tasks.ts";

export const projectState = z.enum(["active", "later", "finished", "trashed"]);
export type ProjectState = z.infer<typeof projectState>;

/** One line of the Projects list (AC-004.1 and AC-004.5). */
export const projectSummary = z.object({
  id: z.string(),
  name: z.string(),
  ready: z.number(),
  withOthers: z.number(),
  /** AC-005.9: tasks waiting for a day, so the project isn't called stuck. */
  comingBack: z.number(),
  lastChangeId: z.string(),
});
export type ProjectSummary = z.infer<typeof projectSummary>;

/** What every answer about one project says (AC-004.1). */
export const projectView = z.object({
  id: z.string(),
  name: z.string(),
  doneWhen: z.string(),
  state: projectState,
  lastChangeId: z.string(),
});
export type ProjectView = z.infer<typeof projectView>;

/** A task as its project's page shows it; notes load only when one task is opened (AC-004.3). */
export const projectTask = z.object({
  id: z.string(),
  words: z.string(),
  state: z.enum(["ready", "with_others", "later", "done"]),
  placeId: z.string().nullable(),
  withWhom: z.string().nullable(),
  handedOverOn: z.string().nullable(),
  readySince: z.string().nullable(),
  doneAt: z.string().nullable(),
  /** AC-005.1: a due date, in the words and order its own list uses. */
  dueOn: z.string().nullable(),
  bringBackOn: z.string().nullable(),
  /** AC-005.9: the group its page shows it in, so a waiting task shows once. */
  group: z.enum(["ready", "with_others", "coming_back", "later", "done"]),
  lastChangeId: z.string().nullable(),
});
export type ProjectTask = z.infer<typeof projectTask>;

export const projectDetail = projectView.extend({ tasks: z.array(projectTask) });
export type ProjectDetail = z.infer<typeof projectDetail>;

export const movedProject = projectView.extend({
  /** AC-005.10: how many tasks went to Unsorted, which the screen says. */
  returned: z.number(),
});
export type MovedProject = z.infer<typeof movedProject>;

export const restoreProjectResult = z.object({
  project: projectView,
  placesReplaced: z.number(),
  returned: z.number(),
});
export type RestoreProjectResult = z.infer<typeof restoreProjectResult>;

function accountHeader(): string | null {
  return pageAccountNow()?.id ?? null;
}

/** AC-004.1 and AC-004.5: the active projects, stuck ones first. */
export function listProjects(signal?: AbortSignal) {
  return request("/api/projects", z.array(projectSummary), {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

/** AC-004.3: one project with its own tasks. */
export function getProject(id: string, signal?: AbortSignal) {
  return request(`/api/projects/${encodeURIComponent(id)}`, projectDetail, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

/** AC-004.1: the ID is made here, so a retry after a lost answer never makes a second project. */
export function createProject(input: {
  id: string;
  changeId: string;
  name: string;
  doneWhen?: string;
}) {
  return request("/api/projects", projectView, {
    method: "POST",
    body: {
      id: input.id,
      changeId: input.changeId,
      name: input.name,
      ...(input.doneWhen === undefined ? {} : { doneWhen: input.doneWhen }),
    },
    account: accountHeader(),
  });
}

/** AC-004.1 and AC-004.12: only the fields someone changed. */
export function editProject(input: {
  id: string;
  changeId: string;
  name?: string;
  doneWhen?: string;
}) {
  return request(`/api/projects/${encodeURIComponent(input.id)}`, projectView, {
    method: "PATCH",
    body: {
      changeId: input.changeId,
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.doneWhen === undefined ? {} : { doneWhen: input.doneWhen }),
    },
    account: accountHeader(),
  });
}

/** AC-004.2: a step becomes a Ready task in its project. */
export function addStep(input: {
  projectId: string;
  id: string;
  changeId: string;
  words: string;
  placeId?: string;
  withWhom?: string;
}) {
  return request(`/api/projects/${encodeURIComponent(input.projectId)}/steps`, taskDetail, {
    method: "POST",
    body: {
      id: input.id,
      changeId: input.changeId,
      words: input.words,
      ...(input.placeId === undefined ? {} : { placeId: input.placeId }),
      ...(input.withWhom === undefined ? {} : { withWhom: input.withWhom }),
    },
    account: accountHeader(),
  });
}

/** AC-004.8 to AC-004.10: finish, move to Later, reopen or delete. */
export function moveProject(input: {
  id: string;
  changeId: string;
  from: ProjectState;
  to: ProjectState;
  tasks?: "finish" | "keep" | "delete";
}) {
  return request(`/api/projects/${encodeURIComponent(input.id)}/move`, movedProject, {
    method: "POST",
    body: {
      changeId: input.changeId,
      from: input.from,
      to: input.to,
      ...(input.tasks === undefined ? {} : { tasks: input.tasks }),
    },
    account: accountHeader(),
  });
}

/** AC-004.10: a project back from Trash, with the tasks deleted along with it. */
export function restoreProject(input: { id: string; changeId: string }) {
  return request(`/api/projects/${encodeURIComponent(input.id)}/restore`, restoreProjectResult, {
    method: "POST",
    body: { changeId: input.changeId },
    account: accountHeader(),
  });
}
