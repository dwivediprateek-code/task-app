import { oneLine } from "./sort-card.ts";
import { countCharacters } from "./text.ts";

export const projectNameLimit = 120;
export const doneWhenLimit = 300;

export type ProjectState = "active" | "later" | "finished" | "trashed";

/** What a project holds: ready, with others, and waiting for a day. */
export type ProjectCounts = {
  ready: number;
  withOthers: number;
  comingBack: number;
};

export type ProjectLine = ProjectCounts & { state: ProjectState };

/**
 * R-007: stuck means active, with no Ready task, no With others task and no task waiting for
 * a bring back date. It is worked out each time, never stored.
 */
export function isStuck(project: ProjectLine): boolean {
  return (
    project.state === "active" &&
    project.ready === 0 &&
    project.withOthers === 0 &&
    project.comingBack === 0
  );
}

/** AC-004.5: the one line under a project's name, in words as well as colour. */
export function projectLine(project: ProjectLine): string {
  if (isStuck(project)) return "Stuck: no next step";
  if (project.ready > 0) return project.ready === 1 ? "1 ready" : `${project.ready} ready`;
  if (project.withOthers > 0) {
    return project.withOthers === 1 ? "1 with others" : `${project.withOthers} with others`;
  }
  if (project.comingBack > 0) {
    return project.comingBack === 1 ? "1 coming back" : `${project.comingBack} coming back`;
  }
  return "";
}

export type ProjectOrder = { id: string; name: string; stuck: boolean };

/** AC-004.1: stuck ones first, then by name ignoring case, then by ID. */
export function compareProjects(a: ProjectOrder, b: ProjectOrder): number {
  if (a.stuck !== b.stuck) return a.stuck ? -1 : 1;
  const aName = a.name.toLowerCase();
  const bName = b.name.toLowerCase();
  if (aName !== bName) return aName < bName ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** AC-004.7: the Projects list on Ready orders its rows the way the Projects screen does. */
export function orderProjects<
  Project extends {
    id: string;
    name: string;
    ready: number;
    withOthers: number;
    comingBack: number;
  },
>(projects: readonly Project[]): Project[] {
  return [...projects].sort((a, b) =>
    compareProjects(
      { id: a.id, name: a.name, stuck: isStuck({ state: "active", ...a }) },
      { id: b.id, name: b.name, stuck: isStuck({ state: "active", ...b }) },
    ),
  );
}

export type ProjectFields = { name?: "missing" | "too_long"; doneWhen?: "too_long" };

export type ProjectCheck = {
  /** The name and "Done when" as they will be saved. */
  name: string;
  doneWhen: string;
  /** How many characters to remove from each field, or 0. */
  removeName: number;
  removeDoneWhen: number;
  /** Empty when the project can be saved. */
  fields: ProjectFields;
};

/** AC-004.1: the card, the project page and the server refuse the same things. */
export function checkProject({ name, doneWhen }: { name: string; doneWhen: string }): ProjectCheck {
  const cleanName = oneLine(name);
  const cleanDoneWhen = oneLine(doneWhen);
  const nameSize = countCharacters(cleanName);
  const doneWhenSize = countCharacters(cleanDoneWhen);
  const fields: ProjectFields = {};
  if (cleanName === "") fields.name = "missing";
  else if (nameSize > projectNameLimit) fields.name = "too_long";
  if (doneWhenSize > doneWhenLimit) fields.doneWhen = "too_long";
  return {
    name: cleanName,
    doneWhen: cleanDoneWhen,
    removeName: Math.max(0, nameSize - projectNameLimit),
    removeDoneWhen: Math.max(0, doneWhenSize - doneWhenLimit),
    fields,
  };
}

/** AC-004.4: a project made from a card starts with the first 120 characters of its words. */
export function suggestedName(words: string): string {
  return [...oneLine(words)].slice(0, projectNameLimit).join("");
}

export type ChoiceCounts = { tasks: number; done: number };

/** AC-004.8: finishing asks about the tasks that would otherwise stay unfinished. */
export function finishQuestion(tasks: number): string {
  return tasks === 1 ? "1 task is still open." : `${tasks} tasks are still open.`;
}

/** AC-004.10: a delete says how many tasks it would take, and how many of those are done. */
export function deleteQuestion(tasks: number, done: number): string {
  if (tasks === 1)
    return done === 1 ? "It has 1 task, and it's done." : "It has 1 task, and it isn't done.";
  const doneWords = done === 0 ? "none are done" : done === 1 ? "1 is done" : `${done} are done`;
  return `It has ${tasks} tasks, and ${doneWords}.`;
}

/** AC-005.10: making a project active says how many tasks' days had come. */
export function returnedWords(count: number): string {
  return count === 1
    ? "1 task's day has come, so it's in Unsorted."
    : `${count} tasks' day has come, so they're in Unsorted.`;
}

/** AC-004.9: a task in a Later project is hidden from its lists until it is active. */
export function hiddenInLater(name: string): string {
  return `It's in ${name}, which is in Later, so it's hidden until you make that active.`;
}

/** AC-004.8 and AC-004.10: a task that left a project says which one, and why. */
export function leftProject(name: string, was: "done" | "trashed"): string {
  return was === "done"
    ? `It left ${name}, which is finished.`
    : `It left ${name}, which is in Trash.`;
}
