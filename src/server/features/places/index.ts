import { randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import { defaultPlaces } from "../../../shared/default-places.ts";
import type { Place } from "../../../shared/places.ts";
import type { AccountsTables, ProductTables } from "../../db/tables.ts";
import { isPlaceId, listPlacesIn, renumberPlaces } from "./place-rules.ts";

export { type AddPlaceResult, addPlace } from "./add-place.ts";
export { type MovePlaceResult, movePlace } from "./move-place.ts";
export { isPlaceId, listPlacesIn, placeOf, renumberPlaces } from "./place-rules.ts";
export {
  type RecolourPlaceResult,
  recolourPlace,
  type SwappedPlace,
} from "./recolour-place.ts";
export { type RenamePlaceResult, renamePlace } from "./rename-place.ts";
export type { Place };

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

/** AC-002.7 and AC-009.1: the person's places in their own order. */
export async function listPlaces(
  withAccount: <T>(
    accountId: string,
    work: (product: Kysely<ProductTables>) => Promise<T>,
  ) => Promise<T>,
  accountId: string,
): Promise<Place[]> {
  return withAccount(accountId, listPlacesIn);
}

/** Looked up in the same transaction as the change, so a missing and another account's place match. */
export async function hasPlace(product: Kysely<ProductTables>, placeId: string): Promise<boolean> {
  if (!isPlaceId(placeId)) return false;
  const place = await product
    .selectFrom("places")
    .select("id")
    .where("id", "=", placeId)
    .executeTakeFirst();
  return place !== undefined;
}

/** The place a restored or moved task goes to when its own place is gone (R-004, R-008). */
export async function anywherePlaceId(product: Kysely<ProductTables>): Promise<string | null> {
  const place = await product
    .selectFrom("places")
    .select("id")
    .where("is_anywhere", "=", true)
    .orderBy("position")
    .executeTakeFirst();
  return place?.id ?? null;
}

/** Looks up one place inside a transaction, or null when missing or not a valid UUID. */
export async function placeById(
  product: Kysely<ProductTables>,
  placeId: string,
): Promise<{ id: string; isAnywhere: boolean } | null> {
  if (!isPlaceId(placeId)) return null;
  const row = await product
    .selectFrom("places")
    .select(["id", "is_anywhere"])
    .where("id", "=", placeId)
    .executeTakeFirst();
  return row ? { id: row.id, isAnywhere: row.is_anywhere } : null;
}

/** Removes a non-Anywhere place and renumbers the remaining places in the same transaction. */
export async function removePlaceRow(
  product: Kysely<ProductTables>,
  placeId: string,
  now: Date,
): Promise<boolean> {
  const deleted = await product.deleteFrom("places").where("id", "=", placeId).executeTakeFirst();
  if (Number(deleted.numDeletedRows) === 0) return false;
  const remaining = await product.selectFrom("places").select("id").orderBy("position").execute();
  await renumberPlaces(
    product,
    remaining.map((row) => row.id),
    now,
  );
  return true;
}
