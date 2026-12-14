import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { finishReset, resetById } from "../resets/index.ts";
import { type ResetView, viewIn } from "./view.ts";

export type EndOutcome =
  | { ok: true; view: ResetView }
  | { ok: false; code: "not_found" | "not_clear" | "ran_out" };

const sevenDays = 7 * 24 * 60 * 60 * 1000;

/**
 * AC-006.8 "End without counting": only once no step is still to do, and it never sets a week, so
 * it can't count. Sending it twice answers with the view again.
 */
export async function endWithoutCounting(
  withAccount: Database["withAccount"],
  accountId: string,
  { id }: { id: string },
  { today, timeZone }: { today: string; timeZone: string },
  now: Date,
): Promise<EndOutcome> {
  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const reset = await resetById(product, id);
    if (!reset) return { ok: false, code: "not_found" };
    if (reset.finishedAt !== null) {
      return { ok: true, view: await viewIn(product, today, timeZone, now) };
    }
    if (reset.results.includes("to_do")) return { ok: false, code: "not_clear" };
    if (now.getTime() - reset.startedAt.getTime() >= sevenDays) {
      return { ok: false, code: "ran_out" };
    }

    await finishReset(product, reset.id, now, null);
    return { ok: true, view: await viewIn(product, today, timeZone, now) };
  });
}
