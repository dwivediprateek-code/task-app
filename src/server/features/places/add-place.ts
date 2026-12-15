import { isPlaceColour, maxPlaces, type Place, validatePlaceName } from "../../../shared/places.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { isPlaceId, mapPlaceUniqueError, placeOf } from "./place-rules.ts";

export type AddPlaceResult =
  | { ok: true; created: boolean; place: Place }
  | {
      ok: false;
      code:
        | "invalid_id"
        | "name_empty"
        | "name_too_long"
        | "colour_unknown"
        | "name_taken"
        | "colour_taken"
        | "too_many"
        | "id_taken";
    };

/** AC-009.1, AC-009.12: add a place with a client-made ID; a repeat with the same ID returns 200. */
export async function addPlace(
  withAccount: Database["withAccount"],
  accountId: string,
  input: { id: unknown; name: unknown; colour: unknown },
  now: Date,
): Promise<AddPlaceResult> {
  if (!isPlaceId(input.id)) return { ok: false, code: "invalid_id" };
  if (typeof input.name !== "string") return { ok: false, code: "name_empty" };
  const nameCheck = validatePlaceName(input.name);
  if (!nameCheck.ok) return { ok: false, code: nameCheck.code };
  if (!isPlaceColour(input.colour)) return { ok: false, code: "colour_unknown" };

  const id = input.id;
  const name = nameCheck.name;
  const colour = input.colour;

  try {
    return await withAccount(accountId, async (product): Promise<AddPlaceResult> => {
      await takeTurn(product);
      const existing = await product.selectFrom("places").selectAll().orderBy("position").execute();

      const same = existing.find((row) => row.id === id);
      if (same) return { ok: true, created: false, place: placeOf(same) };

      if (existing.length >= maxPlaces) return { ok: false, code: "too_many" };
      if (existing.some((row) => row.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, code: "name_taken" };
      }
      if (existing.some((row) => row.colour === colour)) {
        return { ok: false, code: "colour_taken" };
      }

      const nextPosition =
        existing.length === 0 ? 0 : Math.max(...existing.map((row) => row.position)) + 1;
      const inserted = await product
        .insertInto("places")
        .values({
          id,
          account_id: accountId,
          name,
          colour,
          position: nextPosition,
          is_anywhere: false,
          created_at: now,
          updated_at: now,
        })
        // Another account's row is invisible under RLS, so onConflict avoids aborting the tx.
        .onConflict((conflict) => conflict.column("id").doNothing())
        .returning(["id", "name", "colour", "is_anywhere"])
        .executeTakeFirst();
      if (!inserted) return { ok: false, code: "id_taken" };
      return { ok: true, created: true, place: placeOf(inserted) };
    });
  } catch (error) {
    const code = mapPlaceUniqueError(error);
    if (code) return { ok: false, code };
    throw error;
  }
}
