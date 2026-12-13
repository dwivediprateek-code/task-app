import { sql } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { Thought } from "./catch-thought.ts";

/** AC-001.5: newest received first, then by ID, so two in the same moment still have an order. */
export async function listUnsorted(
  withAccount: Database["withAccount"],
  accountId: string,
): Promise<Thought[]> {
  return withAccount(accountId, (product) =>
    product
      .selectFrom("tasks")
      .select(["id", "words", sql<boolean>`note <> ''`.as("hasNote")])
      .where("state", "=", "unsorted")
      .orderBy("created_at", "desc")
      .orderBy("id", "desc")
      .execute(),
  );
}
