import { oneLine } from "./sort-card.ts";
import { countCharacters } from "./text.ts";

export const projectNameLimit = 120;
export const doneWhenLimit = 300;

export type ProjectState = "active" | "later" | "finished" | "trashed";

/** What a project holds. `comingBack` is always 0 until 005 gives tasks a bring back date. */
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
  // Only a task waiting for a date reaches here, and 005 gives that its words.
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
