import { currentStep } from "../../../shared/reset-steps.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { type Reset, resetById, saveResults } from "../resets/index.ts";
import { settle } from "./settle.ts";
import { itemsLeft, looseEndsCount, type ResetView, stuckProjects, viewIn } from "./view.ts";

export type ClearCode = "not_found" | "ended" | "ran_out" | "not_clear" | "invalid";

export type ClearOutcome =
  | { ok: true; view: ResetView; movedOn: boolean }
  | { ok: false; code: ClearCode };

const sevenDays = 7 * 24 * 60 * 60 * 1000;

function ranOut(reset: Reset, now: Date): boolean {
  return now.getTime() - reset.startedAt.getTime() >= sevenDays;
}

/** AC-006.2 and AC-006.8: the server decides whether a step is really clear. */
async function isClear(
  product: Parameters<typeof itemsLeft>[0],
  reset: Reset,
  step: number,
  today: string,
): Promise<boolean> {
  if (step === 2) return true;
  if (step === 1) return (await looseEndsCount(product)) === 0;
  if (step === 3) return (await stuckProjects(product, today)).stuck.length === 0;
  return (await itemsLeft(product, reset, step as 4 | 5, today)).length === 0;
}

/**
 * AC-006.2, AC-006.13 and AC-006.14: clear or skip the current step. A repeat is answered from the
 * saved result, before anything else, so a step sent twice is safe even after the reset ended. A
 * request for a step that has moved on changes nothing and says the reset moved on.
 */
export async function clearStep(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, step, result }: { id: string; step: number; result: "clear" | "skipped" },
  { today, timeZone }: { today: string; timeZone: string },
  now: Date,
): Promise<ClearOutcome> {
  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const reset = await resetById(product, id);
    if (!reset) return { ok: false, code: "not_found" };
    if (step < 1 || step > 5) return { ok: false, code: "invalid" };

    const saved = reset.results[step - 1];
    if (saved === result || (result === "clear" && saved === "nothing")) {
      return { ok: true, view: await viewIn(product, today, timeZone, now), movedOn: false };
    }
    if (reset.finishedAt !== null) return { ok: false, code: "ended" };
    if (ranOut(reset, now)) return { ok: false, code: "ran_out" };

    const at = currentStep(reset.results);
    if (at !== step) {
      return { ok: true, view: await viewIn(product, today, timeZone, now), movedOn: true };
    }
    if (result === "clear" && !(await isClear(product, reset, step, today))) {
      return { ok: false, code: "not_clear" };
    }

    const results = [...reset.results];
    results[step - 1] = result;
    await saveResults(product, reset.id, results);
    await settle(product, accountId, { ...reset, results }, { today, timeZone, now });
    return { ok: true, view: await viewIn(product, today, timeZone, now), movedOn: false };
  });
}
