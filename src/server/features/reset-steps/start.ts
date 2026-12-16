import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { resetById, startReset, unfinishedReset } from "../resets/index.ts";
import { settle } from "./settle.ts";
import { type ResetView, viewIn } from "./view.ts";

export type StartOutcome =
  | { ok: true; created: boolean; view: ResetView }
  | { ok: false; code: "not_found" };

/**
 * AC-006.1: the device makes the reset's ID, and a second press, or a press on another device,
 * answers with the one already under way. Taking the account's turn makes two presses one reset.
 * AC-006.15: an ID that belongs to someone else answers as one that doesn't exist.
 */
export async function startResetHere(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, today, timeZone }: { id: string; today: string; timeZone: string },
  now: Date,
): Promise<StartOutcome> {
  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const existing = await unfinishedReset(product, now);
    if (existing) {
      return { ok: true, created: false, view: await viewIn(product, today, timeZone, now) };
    }

    await startReset(product, accountId, id, now);
    const started = await resetById(product, id);
    if (!started) return { ok: false, code: "not_found" };
    if (started.finishedAt === null) {
      await settle(product, accountId, started, { today, timeZone, now });
    }
    return { ok: true, created: true, view: await viewIn(product, today, timeZone, now) };
  });
}
