import { messages } from "../../../shared/messages.ts";
import type { ProjectCheck } from "../../../shared/projects.ts";
import { TextField } from "../../ui/field.tsx";

export type ProjectProblems = { name?: string | undefined; doneWhen?: string | undefined };

/** AC-004.1: the words beside each field the server or the rules refuse. */
export function problemsFor(check: ProjectCheck): ProjectProblems {
  return {
    ...(check.fields.name === "missing" ? { name: messages.projectNameMissing } : {}),
    ...(check.fields.name === "too_long"
      ? { name: messages.projectNameTooLong(check.removeName) }
      : {}),
    ...(check.fields.doneWhen === "too_long"
      ? { doneWhen: messages.doneWhenTooLong(check.removeDoneWhen) }
      : {}),
  };
}

/** Focus the first field that needs attention, as the keyboard owner expects (AC-004.1). */
export function focusFirstProblem(problems: ProjectProblems, prefix: string): void {
  const id = problems.name ? `${prefix}-name` : problems.doneWhen ? `${prefix}-done-when` : null;
  if (!id) return;
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

export function ProjectFields({
  prefix,
  name,
  doneWhen,
  onName,
  onDoneWhen,
  problems,
  readOnly = false,
}: {
  prefix: string;
  name: string;
  doneWhen: string;
  onName: (value: string) => void;
  onDoneWhen: (value: string) => void;
  problems: ProjectProblems;
  readOnly?: boolean;
}) {
  return (
    <>
      <TextField
        id={`${prefix}-name`}
        label="Name"
        value={name}
        onChange={onName}
        readOnly={readOnly}
        {...(problems.name ? { error: problems.name } : {})}
      />
      <TextField
        id={`${prefix}-done-when`}
        label="Done when"
        value={doneWhen}
        onChange={onDoneWhen}
        readOnly={readOnly}
        hint="Up to 300 characters, and optional."
        {...(problems.doneWhen ? { error: problems.doneWhen } : {})}
      />
    </>
  );
}
