import { randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import { defaultPlaces } from "../../../shared/default-places.ts";
import type { AccountsTables, ProductTables } from "../../db/tables.ts";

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

export type Place = { id: string; name: string; colour: string };

/** AC-002.7: the person's places in their own order. */
export async function listPlaces(
  withAccount: <T>(
    accountId: string,
    work: (product: Kysely<ProductTables>) => Promise<T>,
  ) => Promise<T>,
  accountId: string,
): Promise<Place[]> {
  return withAccount(accountId, (product) =>
    product.selectFrom("places").select(["id", "name", "colour"]).orderBy("position").execute(),
  );
}

/** Looked up in the same transaction as the change, so a missing and another account's place match. */
export async function hasPlace(product: Kysely<ProductTables>, placeId: string): Promise<boolean> {
  const place = await product
    .selectFrom("places")
    .select("id")
    .where("id", "=", placeId)
    .executeTakeFirst();
  return place !== undefined;
}

/** The place a restored task goes to when its own place is gone (R-008). */
export async function anywherePlaceId(product: Kysely<ProductTables>): Promise<string | null> {
  const place = await product
    .selectFrom("places")
    .select("id")
    .where("is_anywhere", "=", true)
    .orderBy("position")
    .executeTakeFirst();
  return place?.id ?? null;
}
