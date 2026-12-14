import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { answerItem, itemsOf, resetById } from "../resets/index.ts";
import { settle } from "./settle.ts";
import { type ResetView, viewIn } from "./view.ts";

export type AnswerOutcome =
  | { ok: true; view: ResetView }
  | { ok: false; code: "not_found" | "ended" | "ran_out" | "invalid" };

const sevenDays = 7 * 24 * 60 * 60 * 1000;

/**
 * AC-006.6 and AC-006.7: "Still waiting" and "Keep" are the two answers that change nothing on the
 * task itself, so the reset saves them. Keep also records the look, so other things come up next
 * time. A repeat, or an item no longer in its list, is fine and changes nothing.
 */
export async function answerResetItem(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, step, itemId }: { id: string; step: number; itemId: string },
  { today, timeZone }: { today: string; timeZone: string },
  now: Date,
): Promise<AnswerOutcome> {
  if (step !== 4 && step !== 5) return { ok: false, code: "invalid" };

  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const reset = await resetById(product, id);
    if (!reset) return { ok: false, code: "not_found" };

    const items = await itemsOf(product, reset.id, step);
    const item = items.find((one) => one.taskId === itemId || one.projectId === itemId);
    if (!item) return { ok: false, code: "not_found" };
    // A repeat is safe even after the reset ended or ran out: it already did its work once.
    if (item.answeredAt !== null) {
      return { ok: true, view: await viewIn(product, today, timeZone, now) };
    }
    if (reset.finishedAt !== null) return { ok: false, code: "ended" };
    if (now.getTime() - reset.startedAt.getTime() >= sevenDays) {
      return { ok: false, code: "ran_out" };
    }

    await answerItem(product, reset.id, step, itemId, now);
    if (step === 5) {
      if (item.taskId) {
        await product
          .updateTable("tasks")
          .set({ last_looked_at: now })
          .where("id", "=", item.taskId)
          .execute();
      } else if (item.projectId) {
        await product
          .updateTable("projects")
          .set({ last_looked_at: now })
          .where("id", "=", item.projectId)
          .execute();
      }
    }
    await settle(product, accountId, reset, { today, timeZone, now });
    return { ok: true, view: await viewIn(product, today, timeZone, now) };
  });
}
