import { compareProjects, isStuck } from "../../../shared/projects.ts";
import type { Database } from "../../db/open-database.ts";
import { projectsIn } from "../projects/index.ts";
import { countProjectTasks } from "../tasks/index.ts";

/** AC-004.1 and AC-004.5: one line of a project on the Projects list. */
export type ProjectSummary = {
  id: string;
  name: string;
  ready: number;
  withOthers: number;
  /** AC-005.9: Ready and Later tasks waiting for a day, so the project isn't called stuck. */
  comingBack: number;
  lastChangeId: string;
};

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
    const rows = await projectsIn(product, "active");
    const counts = await countProjectTasks(
      product,
      rows.map((row) => row.id),
      today,
    );

    return rows
      .map((row) => {
        const count = counts.get(row.id) ?? { ready: 0, withOthers: 0, comingBack: 0 };
        return {
          id: row.id,
          name: row.name,
          ready: count.ready,
          withOthers: count.withOthers,
          comingBack: count.comingBack,
          lastChangeId: row.last_change_id,
          stuck: isStuck({
            state: "active",
            ready: count.ready,
            withOthers: count.withOthers,
            comingBack: count.comingBack,
          }),
        };
      })
      .sort(compareProjects)
      .map(({ stuck: _stuck, ...summary }) => summary);
  });
}
