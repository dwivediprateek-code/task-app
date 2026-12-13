import { randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import { defaultPlaces } from "../../../shared/default-places.ts";
import type { AccountsTables } from "../../db/tables.ts";

/**
 * R-004: every new account gets the five default places, saved in the same transaction as the
 * account. The accounts role may add places but never read them (AC-001.1).
 */
export async function addDefaultPlaces(
  db: Kysely<AccountsTables>,
  accountId: string,
  now: Date,
): Promise<void> {
  await db
    .insertInto("places")
    .values(
      defaultPlaces.map((place, position) => ({
        id: randomUUID(),
        account_id: accountId,
        name: place.name,
        colour: place.colour,
        position,
        is_anywhere: place.isAnywhere,
        created_at: now,
        updated_at: now,
      })),
    )
    .execute();
}
