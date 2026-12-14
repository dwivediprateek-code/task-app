import { redoResults } from "../../../shared/reset-steps.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { resetById, saveResults } from "../resets/index.ts";
import { settle } from "./settle.ts";
import { type ResetView, viewIn } from "./view.ts";

export type RedoOutcome =
  | { ok: true; view: ResetView }
  | { ok: false; code: "not_found" | "ended" | "ran_out" };

const sevenDays = 7 * 24 * 60 * 60 * 1000;

/**
 * AC-006.8 "Do them now": every skipped step goes back in order, and steps with nothing to show
 * clear themselves again. Answers already given stay answered.
 */
export async function redoSkipped(
  withAccount: Database["withAccount"],
  accountId: string,
  { id }: { id: string },
  { today, timeZone }: { today: string; timeZone: string },
  now: Date,
): Promise<RedoOutcome> {
  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const reset = await resetById(product, id);
    if (!reset) return { ok: false, code: "not_found" };
    if (reset.finishedAt !== null) return { ok: false, code: "ended" };
    if (now.getTime() - reset.startedAt.getTime() >= sevenDays) {
      return { ok: false, code: "ran_out" };
    }

    const results = redoResults(reset.results);
    await saveResults(product, reset.id, results);
    await settle(product, accountId, { ...reset, results }, { today, timeZone, now });
    return { ok: true, view: await viewIn(product, today, timeZone, now) };
  });
}
