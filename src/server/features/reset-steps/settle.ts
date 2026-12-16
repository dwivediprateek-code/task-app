import type { Kysely } from "kysely";
import { currentStep, type StepResult } from "../../../shared/reset-steps.ts";
import { weekStartsOn } from "../../../shared/reset-weeks.ts";
import type { ProductTables } from "../../db/tables.ts";
import {
  chooseItems,
  finishReset,
  itemsOf,
  type Reset,
  resetSchedule,
  saveResults,
} from "../resets/index.ts";
import { chaseRows, laterSources, looseEndRows, twoWeekRows } from "../tasks/index.ts";
import { itemsLeft, stuckProjects } from "./view.ts";

/**
 * R-010: after a start, a clear, a skip or a redo, walk from the first step still to do. A step
 * with nothing to show clears itself; otherwise the walk stops. With no step left and nothing
 * skipped, the reset ends and counts for the week it ended in. Saved once, at the end.
 */
export async function settle(
  product: Kysely<ProductTables>,
  accountId: string,
  reset: Reset,
  { today, timeZone, now }: { today: string; timeZone: string; now: Date },
): Promise<void> {
  const results: StepResult[] = [...reset.results];
  let changed = false;

  for (;;) {
    const at = currentStep(results);
    if (at === null) {
      if (changed) await saveResults(product, reset.id, results);
      const schedule = await resetSchedule(product);
      await finishReset(product, reset.id, now, weekStartsOn(today, schedule));
      return;
    }
    if (at === "skipped") break;

    if (at === 2) {
      const weeks = await twoWeekRows(product, today, timeZone);
      const anything = weeks.overdue.length + weeks.ahead.length + weeks.done.length > 0;
      if (anything) break;
      results[1] = "nothing";
      changed = true;
      continue;
    }

    if (at === 4 || at === 5) {
      let items = await itemsOf(product, reset.id, at);
      if (items.length === 0) {
        if (at === 4) {
          await chooseItems(
            product,
            accountId,
            reset.id,
            4,
            (await chaseRows(product, today)).map((row) => ({ taskId: row.id })),
          );
        } else {
          await chooseItems(
            product,
            accountId,
            reset.id,
            5,
            (await laterSources(product, reset.startedAt)).map((source) =>
              source.kind === "task"
                ? { taskId: source.task.id }
                : { projectId: source.project.id },
            ),
          );
        }
        items = await itemsOf(product, reset.id, at);
        if (items.length === 0) {
          results[at - 1] = "nothing";
          changed = true;
          continue;
        }
      }
      if ((await itemsLeft(product, reset, at, today)).length === 0) {
        results[at - 1] = "clear";
        changed = true;
        continue;
      }
      break;
    }

    const empty =
      at === 1
        ? (await looseEndRows(product)).length === 0
        : (await stuckProjects(product, today)).stuck.length === 0;
    if (!empty) break;
    results[at - 1] = "nothing";
    changed = true;
  }

  if (changed) await saveResults(product, reset.id, results);
}
