import type { ProjectState } from "../../../shared/projects.ts";
import type { TaskState } from "../../db/tables.ts";

export type Settle = {
  /** The project the task keeps, or null when it leaves. */
  projectId: string | null;
  /** AC-004.9: the task stays, but Ready, With others and Later hide it until the project is active. */
  hiddenIn: string | null;
  /** AC-004.8 and AC-004.10: the task left a finished or deleted project, which the screen says. */
  leftProject: string | null;
};

/**
 * The one place that decides a task's project when the task changes state. The table is in
 * specs/features/004-projects/design.md, "Rules".
 */
export function settleProject({
  project,
  to,
}: {
  project: { id: string; name: string; state: ProjectState } | null;
  to: TaskState;
}): Settle {
  const stays: Settle = { projectId: project?.id ?? null, hiddenIn: null, leftProject: null };
  if (!project) return stays;

  const moving = to === "ready" || to === "with_others" || to === "later";
  if (project.state === "active") return stays;
  if (project.state === "later") {
    return moving ? { ...stays, hiddenIn: project.name } : stays;
  }
  if (project.state === "finished") {
    return moving ? { projectId: null, hiddenIn: null, leftProject: project.name } : stays;
  }
  // A task in Trash keeps its link; once it is going anywhere, even Done, it leaves.
  return { projectId: null, hiddenIn: null, leftProject: project.name };
}
