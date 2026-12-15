import type { Kysely } from "kysely";
import {
  earlierWeeks,
  type ResetLine,
  resetLine,
  resetsFinished,
  weekStartsOn,
} from "../../../shared/reset-weeks.ts";
import type { Database } from "../../db/open-database.ts";
import type { AccountsTables } from "../../db/tables.ts";
import { signedUpAt } from "../accounts/index.ts";
import {
  countedWeek,
  countedWeeksBetween,
  dismissLine,
  resetSchedule,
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
    const schedule = await resetSchedule(product);
    const thisWeek = weekStartsOn(today, schedule);
    const settings = await resetSettings(product);
    const reset = await unfinishedReset(product, now);
    const earlier = earlierWeeks(thisWeek, schedule, 5);
    const earliest = earlier[earlier.length - 1] ?? thisWeek;
    return {
      line: resetLine({
        today,
        signedUpOn,
        counted: await countedWeek(product, thisWeek),
        dismissedWeek: settings.dismissedWeekStartsOn,
        unfinished: reset !== null,
        schedule,
      }),
      finished: resetsFinished({
        firstWeek: settings.firstWeekStartsOn,
        thisWeek,
        countedWeeks:
          settings.firstWeekStartsOn === null
            ? []
            : await countedWeeksBetween(product, earliest, thisWeek),
        schedule,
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
  await withAccount(accountId, async (product) => {
    const schedule = await resetSchedule(product);
    await dismissLine(product, accountId, weekStartsOn(today, schedule));
  });
}
