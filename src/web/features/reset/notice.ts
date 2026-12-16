/**
 * AC-006.12 and AC-006.13: the one line above a step, kept until the next answer. It says what an
 * answer here did, with Open, or that another device got there first.
 */
export type ResetNotice = { text: string; movedOn?: true } & (
  | { id: string; kind: "task" | "project" }
  | { id?: undefined }
);

export const answeredElsewhere = "It was answered somewhere else. Here the step is now.";
export const movedOnElsewhere = "This reset moved on somewhere else.";
