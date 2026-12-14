import type { Kysely } from "kysely";
import type { ProductTables, ProjectRow } from "../../db/tables.ts";

/**
 * AC-006.7: a Later project is asked about in step 5 until it has been looked at since the reset
 * started. Putting it in Later sets that look, so it isn't asked about again in the same reset.
 */
export async function laterProjectsNotLookedAt(
  product: Kysely<ProductTables>,
  since: Date,
): Promise<ProjectRow[]> {
  return product
    .selectFrom("projects")
    .selectAll()
    .where("state", "=", "later")
    .where((builder) =>
      builder.or([builder("last_looked_at", "is", null), builder("last_looked_at", "<", since)]),
    )
    .execute();
}
