import type { Database } from "../../db/open-database.ts";
import { type ProjectSummary as FullSummary, projectSummaries } from "./project-summaries.ts";

/** AC-004.1 and AC-004.5: one line of a project on the Projects list. */
export type ProjectSummary = Omit<FullSummary, "doneWhen" | "stuck">;

/**
 * AC-004.5: the active projects, stuck ones first, then by name. Counts and projects take two
 * queries whatever the number of projects.
 */
export async function listProjects(
  withAccount: Database["withAccount"],
  accountId: string,
  today: string,
): Promise<ProjectSummary[]> {
  return withAccount(accountId, async (product) => {
    const summaries = await projectSummaries(product, today);
    return summaries.map(({ doneWhen: _doneWhen, stuck: _stuck, ...summary }) => summary);
  });
}
