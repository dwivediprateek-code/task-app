import type { Kysely } from "kysely";
import { addDays } from "../../../shared/day.ts";
import {
  type ResetLine,
  resetDay,
  resetLine,
  resetsFinished,
  weekStart,
} from "../../../shared/reset-weeks.ts";
import type { Database } from "../../db/open-database.ts";
import type { AccountsTables } from "../../db/tables.ts";
import { signedUpAt } from "../accounts/index.ts";
import {
  countedWeek,
  countedWeeksBetween,
  dismissLine,
  resetSettings,
  unfinishedReset,
} from "../resets/index.ts";

/** AC-006.9 and AC-006.10: the one line on Ready, and the measure in Settings. */
export type ResetSummary = {
  line: ResetLine;
  finished: { weeks: number; of: number } | null;
};

export async function resetSummary(
  withAccount: Database["withAccount"],
  accounts: Kysely<AccountsTables>,
  accountId: string,
  today: string,
  now: Date,
): Promise<ResetSummary> {
  const signedUpOn = await signedUpAt(accounts, accountId);
  return withAccount(accountId, async (product) => {
    const thisWeek = weekStart(today, resetDay);
    const settings = await resetSettings(product);
    const reset = await unfinishedReset(product, now);
    return {
      line: resetLine({
        today,
        signedUpOn,
        counted: await countedWeek(product, thisWeek),
        dismissedWeek: settings.dismissedWeekStartsOn,
        unfinished: reset !== null,
        resetDay,
      }),
      finished: resetsFinished({
        firstWeek: settings.firstWeekStartsOn,
        thisWeek,
        countedWeeks:
          settings.firstWeekStartsOn === null
            ? []
            : await countedWeeksBetween(product, addDays(thisWeek, -35), thisWeek),
      }),
    };
  });
}

/** AC-006.9: dismissing hides the line on every device until the next reset day. */
export async function dismissResetLine(
  withAccount: Database["withAccount"],
  accountId: string,
  today: string,
): Promise<void> {
  const thisWeek = weekStart(today, resetDay);
  await withAccount(accountId, (product) => dismissLine(product, accountId, thisWeek));
}
