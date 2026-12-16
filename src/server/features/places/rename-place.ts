import { type Place, validatePlaceName } from "../../../shared/places.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { isPlaceId, mapPlaceUniqueError, placeOf } from "./place-rules.ts";

export type RenamePlaceResult =
  | { ok: true; place: Place }
  | {
      ok: false;
      code: "not_found" | "name_empty" | "name_too_long" | "name_taken" | "anywhere_fixed";
    };

/** AC-009.2 and AC-009.6: rename any place other than Anywhere. */
export async function renamePlace(
  withAccount: Database["withAccount"],
  accountId: string,
  input: { id: string; name: unknown },
  now: Date,
): Promise<RenamePlaceResult> {
  if (typeof input.name !== "string") return { ok: false, code: "name_empty" };
  const nameCheck = validatePlaceName(input.name);
  if (!nameCheck.ok) return { ok: false, code: nameCheck.code };
  if (!isPlaceId(input.id)) return { ok: false, code: "not_found" };

  const id = input.id;
  const name = nameCheck.name;

  try {
    return await withAccount(accountId, async (product): Promise<RenamePlaceResult> => {
      await takeTurn(product);
      const existing = await product.selectFrom("places").selectAll().orderBy("position").execute();

      const target = existing.find((row) => row.id === id);
      if (!target) return { ok: false, code: "not_found" };
      if (target.is_anywhere) return { ok: false, code: "anywhere_fixed" };
      if (existing.some((row) => row.id !== id && row.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, code: "name_taken" };
      }
      if (target.name === name) return { ok: true, place: placeOf(target) };

      const updated = await product
        .updateTable("places")
        .set({ name, updated_at: now })
        .where("id", "=", id)
        .returning(["id", "name", "colour", "is_anywhere"])
        .executeTakeFirstOrThrow();
      return { ok: true, place: placeOf(updated) };
    });
  } catch (error) {
    const code = mapPlaceUniqueError(error);
    if (code === "name_taken") return { ok: false, code };
    throw error;
  }
}
