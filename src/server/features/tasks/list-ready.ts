import { compareReady } from "../../../shared/ready.ts";
import type { Database } from "../../db/open-database.ts";

export type ReadyTask = {
  id: string;
  words: string;
  placeId: string;
  readySince: string;
};

/** AC-002.7: everything Ready, in the order it became Ready. A retry never doubles it. */
export async function listReady(
  withAccount: Database["withAccount"],
  accountId: string,
): Promise<ReadyTask[]> {
  const rows = await withAccount(accountId, (product) =>
    product
      .selectFrom("tasks")
      .select(["id", "words", "place_id", "ready_since"])
      .where("state", "=", "ready")
      .execute(),
  );

  return rows
    .flatMap((row) =>
      row.place_id && row.ready_since
        ? [
            {
              id: row.id,
              words: row.words,
              placeId: row.place_id,
              readySince: row.ready_since.toISOString(),
            },
          ]
        : [],
    )
    .sort(compareReady);
}
