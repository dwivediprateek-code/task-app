import type { Database } from "../../db/open-database.ts";
import { placeById } from "../places/index.ts";
import { countTasksAtPlace } from "../tasks/index.ts";

export type CountPlaceTasksResult = { ok: true; count: number } | { ok: false; code: "not_found" };

/** AC-009.5: how many tasks (in any state) would move to Anywhere if this place is deleted. */
export async function countPlaceTasks(
  withAccount: Database["withAccount"],
  accountId: string,
  placeId: string,
): Promise<CountPlaceTasksResult> {
  return withAccount(accountId, async (product) => {
    const place = await placeById(product, placeId);
    if (!place) return { ok: false, code: "not_found" };
    const count = await countTasksAtPlace(product, place.id);
    return { ok: true, count };
  });
}
