import type { Kysely } from "kysely";
import { returnedNote } from "../../../shared/dates.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { projectsById } from "../projects/index.ts";
import { laterProjectIds } from "./project-tasks.ts";

/** The tasks whose day has come: state Later, waiting for a day that isn't ahead. */
async function dueTasks(product: Kysely<ProductTables>, today: string, forUpdate: boolean) {
  let query = product
    .selectFrom("tasks")
    .selectAll()
    .where("state", "=", "later")
    .where("bring_back_on", "<=", today);
  if (forUpdate) query = query.forUpdate();
  const rows = await query.execute();
  if (rows.length === 0) return rows;
  // AC-005.10: a Later project's tasks wait for the project, never for the day alone.
  const hidden = await laterProjectIds(product);
  return rows.filter((row) => !row.project_id || !hidden.has(row.project_id));
}

/**
 * AC-005.4: the one place a Later task returns to Unsorted. It runs inside a transaction that
 * names the account, so it happens once and keeps its old position by the caught moment.
 */
export async function bringBackDue(
  product: Kysely<ProductTables>,
  { today, now }: { today: string; now: Date },
): Promise<number> {
  const due = await dueTasks(product, today, true);
  if (due.length === 0) return 0;

  const projects = await projectsById(
    product,
    due.flatMap((row) => (row.project_id ? [row.project_id] : [])),
  );
  for (const row of due) {
    await product
      .updateTable("tasks")
      .set({
        state: "unsorted",
        place_id: null,
        project_id: null,
        due_on: null,
        bring_back_on: null,
        // A null change ID is what makes an older Undo say it changed.
        last_change_id: null,
        words_before_sort: null,
        note_before_sort: null,
        note: returnedNote({
          note: row.note,
          dueOn: row.due_on,
          projectName: row.project_id ? (projects.get(row.project_id)?.name ?? null) : null,
        }),
        updated_at: now,
      })
      .where("id", "=", row.id)
      .execute();
  }
  return due.length;
}

/** How many of a project's tasks will go to Unsorted when the project becomes active. */
export async function countDueBackForProject(
  product: Kysely<ProductTables>,
  projectId: string,
  today: string,
): Promise<number> {
  const row = await product
    .selectFrom("tasks")
    .select(({ fn }) => fn.countAll<string>().as("count"))
    .where("project_id", "=", projectId)
    .where("state", "=", "later")
    .where("bring_back_on", "<=", today)
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

/**
 * AC-005.4 and AC-005.11: every task route calls this after the sign-in check. It looks first
 * without a lock, so a list with nothing waiting costs almost nothing, and takes the account's
 * turn only when there is work. The second look under the lock is what makes it happen once.
 */
export async function bringBackForAccount(
  withAccount: Database["withAccount"],
  accountId: string,
  { today, now }: { today: string; now: Date },
): Promise<void> {
  const waiting = await withAccount(accountId, (product) => dueTasks(product, today, false));
  if (waiting.length === 0) return;
  await withAccount(accountId, async (product) => {
    await takeTurn(product);
    await bringBackDue(product, { today, now });
  });
}
