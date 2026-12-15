import type { Place } from "../../../shared/places.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { isPlaceId, placeOf, renumberPlaces } from "./place-rules.ts";

export type MovePlaceResult =
  | { ok: true; places: Place[] }
  | { ok: false; code: "not_found" | "invalid_position" };

/** AC-009.4: move one place to a 0-based position (clamped) and renumber in one statement. */
export async function movePlace(
  withAccount: Database["withAccount"],
  accountId: string,
  input: { id: string; position: unknown },
  now: Date,
): Promise<MovePlaceResult> {
  if (typeof input.position !== "number" || !Number.isInteger(input.position)) {
    return { ok: false, code: "invalid_position" };
  }
  if (!isPlaceId(input.id)) return { ok: false, code: "not_found" };

  const id = input.id;
  const requested = input.position;

  return withAccount(accountId, async (product): Promise<MovePlaceResult> => {
    await takeTurn(product);
    const existing = await product.selectFrom("places").selectAll().orderBy("position").execute();

    const fromIndex = existing.findIndex((row) => row.id === id);
    if (fromIndex === -1) return { ok: false, code: "not_found" };

    const targetIndex = Math.max(0, Math.min(existing.length - 1, requested));
    const reordered = [...existing];
    const [moved] = reordered.splice(fromIndex, 1);
    if (!moved) return { ok: false, code: "not_found" };
    reordered.splice(targetIndex, 0, moved);

    const alreadyClean = reordered.every(
      (row, index) => row.id === existing[index]?.id && row.position === index,
    );
    if (!alreadyClean) {
      await renumberPlaces(
        product,
        reordered.map((row) => row.id),
        now,
      );
    }
    return { ok: true, places: reordered.map(placeOf) };
  });
}
