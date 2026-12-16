import { sql } from "kysely";
import { isPlaceColour, type Place, type PlaceColour } from "../../../shared/places.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { isPlaceId, placeOf } from "./place-rules.ts";

export type SwappedPlace = { id: string; name: string; colour: PlaceColour };

export type RecolourPlaceResult =
  | { ok: true; place: Place; swappedWith: SwappedPlace | null }
  | { ok: false; code: "not_found" | "colour_unknown" };

/** AC-009.3: assign a free colour straight away, or swap two places' colours in one statement. */
export async function recolourPlace(
  withAccount: Database["withAccount"],
  accountId: string,
  input: { id: string; colour: unknown },
  now: Date,
): Promise<RecolourPlaceResult> {
  if (!isPlaceColour(input.colour)) return { ok: false, code: "colour_unknown" };
  if (!isPlaceId(input.id)) return { ok: false, code: "not_found" };

  const id = input.id;
  const colour = input.colour;

  return withAccount(accountId, async (product): Promise<RecolourPlaceResult> => {
    await takeTurn(product);
    const existing = await product.selectFrom("places").selectAll().orderBy("position").execute();

    const target = existing.find((row) => row.id === id);
    if (!target) return { ok: false, code: "not_found" };
    if (target.colour === colour) {
      return { ok: true, place: placeOf(target), swappedWith: null };
    }

    const other = existing.find((row) => row.colour === colour && row.id !== id);
    if (other) {
      await sql`
        update places
        set colour = case id when ${id}::uuid then ${colour} else ${target.colour} end,
            updated_at = ${now}
        where id in (${id}::uuid, ${other.id}::uuid)
      `.execute(product);
      return {
        ok: true,
        place: { ...placeOf(target), colour },
        swappedWith: {
          id: other.id,
          name: other.name,
          colour: target.colour as PlaceColour,
        },
      };
    }

    await product
      .updateTable("places")
      .set({ colour, updated_at: now })
      .where("id", "=", id)
      .execute();
    return {
      ok: true,
      place: { ...placeOf(target), colour },
      swappedWith: null,
    };
  });
}
