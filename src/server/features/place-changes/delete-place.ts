import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { anywherePlaceId, placeById, removePlaceRow } from "../places/index.ts";
import { moveTasksToPlace } from "../tasks/index.ts";

export type DeletePlaceResult =
  | { ok: true; moved: number }
  | { ok: false; code: "not_found" | "anywhere_fixed" };

/**
 * AC-009.5, AC-009.6: move every task at this place to Anywhere, remove the place, and renumber
 * the remaining places, all inside one transaction after taking the account's turn.
 */
export async function deletePlace(
  withAccount: Database["withAccount"],
  accountId: string,
  placeId: string,
  now: Date,
): Promise<DeletePlaceResult> {
  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const place = await placeById(product, placeId);
    if (!place) return { ok: false, code: "not_found" };
    if (place.isAnywhere) return { ok: false, code: "anywhere_fixed" };

    const anywhere = await anywherePlaceId(product);
    if (!anywhere) return { ok: false, code: "not_found" };

    const moved = await moveTasksToPlace(product, place.id, anywhere, now);
    const removed = await removePlaceRow(product, place.id, now);
    if (!removed) return { ok: false, code: "not_found" };
    return { ok: true, moved };
  });
}
