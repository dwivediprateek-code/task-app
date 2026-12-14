import type { Kysely } from "kysely";
import type { ProductTables } from "../../db/tables.ts";

/** AC-004.10: the trashed projects the purge may delete for good, oldest first, 500 at a time. */
export async function purgeProjects(product: Kysely<ProductTables>, cutoff: Date): Promise<number> {
  const gone = await product
    .deleteFrom("projects")
    .where(
      "id",
      "in",
      product
        .selectFrom("projects")
        .select("id")
        .where("state", "=", "trashed")
        .where("trashed_at", "<=", cutoff)
        .orderBy("trashed_at", "asc")
        .limit(500),
    )
    .executeTakeFirst();
  return Number(gone.numDeletedRows);
}
