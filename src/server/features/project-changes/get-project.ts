import type { Database } from "../../db/open-database.ts";
import { findProject, type ProjectView, projectViewOf } from "../projects/index.ts";
import { type ProjectTask, projectTasks } from "../tasks/index.ts";

/** AC-004.3: the project page loads its own tasks with it, and never the ones in Trash. */
export type ProjectDetail = ProjectView & { tasks: ProjectTask[] };

export async function getProject(
  withAccount: Database["withAccount"],
  accountId: string,
  id: string,
  today: string,
): Promise<ProjectDetail | null> {
  return withAccount(accountId, async (product) => {
    const project = await findProject(product, id);
    if (!project) return null;
    return { ...projectViewOf(project), tasks: await projectTasks(product, id, today) };
  });
}
