import { type Kysely, sql } from "kysely";
import type { Place, PlaceColour } from "../../../shared/places.ts";
import { isUniqueViolation } from "../../db/errors.ts";
import type { PlaceRow, ProductTables } from "../../db/tables.ts";

/** Accepts both UUIDv4 (default places) and UUIDv7 (places created on a device). */
const uuidShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPlaceId(value: unknown): value is string {
  return typeof value === "string" && uuidShape.test(value);
}

export function placeOf(row: Pick<PlaceRow, "id" | "name" | "colour" | "is_anywhere">): Place {
  return {
    id: row.id,
    name: row.name,
    colour: row.colour as PlaceColour,
    isAnywhere: row.is_anywhere,
  };
}

export async function listPlacesIn(product: Kysely<ProductTables>): Promise<Place[]> {
  const rows = await product
    .selectFrom("places")
    .select(["id", "name", "colour", "is_anywhere"])
    .orderBy("position")
    .execute();
  return rows.map(placeOf);
}

/** Renumbers every place 0..n-1 in one statement, relying on the deferrable unique constraint. */
export async function renumberPlaces(
  product: Kysely<ProductTables>,
  orderedIds: readonly string[],
  now: Date,
): Promise<void> {
  if (orderedIds.length === 0) return;
  const positions = orderedIds.map((_, index) => index);
  await sql`
    update places
    set position = v.pos, updated_at = ${now}
    from unnest(${orderedIds}::uuid[], ${positions}::int[]) as v(id, pos)
    where places.id = v.id
  `.execute(product);
}

export function mapPlaceUniqueError(
  error: unknown,
): "name_taken" | "colour_taken" | "id_taken" | null {
  if (isUniqueViolation(error, "place_name_once")) return "name_taken";
  if (isUniqueViolation(error, "place_colour_once")) return "colour_taken";
  if (isUniqueViolation(error, "places_pkey")) return "id_taken";
  return null;
}
