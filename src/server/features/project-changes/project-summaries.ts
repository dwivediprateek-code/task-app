import type { Kysely } from "kysely";
import { compareProjects, isStuck } from "../../../shared/projects.ts";
import type { ProductTables } from "../../db/tables.ts";
import { projectsIn } from "../projects/index.ts";
import { countProjectTasks } from "../tasks/index.ts";

/** AC-004.1, AC-004.5 and AC-006.5: one line of a project, and whether it is stuck. */
export type ProjectSummary = {
  id: string;
  name: string;
  doneWhen: string;
  ready: number;
  withOthers: number;
  /** AC-005.9: Ready and Later tasks waiting for a day, so the project isn't called stuck. */
  comingBack: number;
  lastChangeId: string;
  stuck: boolean;
};

/**
 * AC-004.5: the active projects, stuck ones first, then by name. Counts and projects take two
 * queries whatever the number of projects. Step 3 and the finish screen share this order.
 */
export async function projectSummaries(
  product: Kysely<ProductTables>,
  today: string,
): Promise<ProjectSummary[]> {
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
        doneWhen: row.done_when,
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
    .sort((a, b) =>
      compareProjects(
        { id: a.id, name: a.name, stuck: a.stuck },
        { id: b.id, name: b.name, stuck: b.stuck },
      ),
    );
}
