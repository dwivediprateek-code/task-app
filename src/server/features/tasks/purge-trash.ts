import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { purgeProjects } from "../projects/index.ts";

const day = 24 * 60 * 60 * 1000;
const batch = 500;

/**
 * AC-003.7 and AC-004.10: after 30 days a trashed task is deleted for good, then a trashed
 * project. The accounts role names the accounts, then each account's own filtered delete runs
 * through withAccount (R-002). Deleting a project only clears its tasks' link.
 */
export async function purgeTrash(database: Database, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * day);
  const accounts = await database.accounts.selectFrom("accounts").select("id").execute();
  let deleted = 0;

  for (const account of accounts) {
    for (;;) {
      const gone = await database.withAccount(
        account.id,
        async (product: Kysely<ProductTables>) => {
          await takeTurn(product);
          return product
            .deleteFrom("tasks")
            .where(
              "id",
              "in",
              product
                .selectFrom("tasks")
                .select("id")
                .where("state", "=", "trashed")
                .where("trashed_at", "<=", cutoff)
                .orderBy("trashed_at", "asc")
                .limit(batch),
            )
            .executeTakeFirst();
        },
      );
      const count = Number(gone.numDeletedRows);
      deleted += count;
      if (count < batch) break;
    }

    for (;;) {
      const purged = await database.withAccount(account.id, async (product) => {
        await takeTurn(product);
        return purgeProjects(product, cutoff);
      });
      if (purged < batch) break;
    }
  }
  return deleted;
}
