import { type CardFields, checkCard, oneLine } from "../../../shared/sort-card.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { hasPlace } from "../places/index.ts";
import { findProject } from "../projects/index.ts";
import { type TaskDetail, taskDetailFor } from "./get-task.ts";

export type AddStepResult =
  | { ok: true; created: boolean; task: TaskDetail }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "project_not_active" }
  | { ok: false; code: "invalid"; fields: CardFields };

/**
 * AC-004.2: a step becomes a Ready task in its project. The device makes the ID, so adding the
 * same step twice, or retrying, makes one task.
 */
export async function addStep(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    projectId,
    id,
    changeId,
    words,
    placeId,
  }: {
    projectId: string;
    id: string;
    changeId: string;
    words: string;
    placeId?: string;
  },
  now: Date,
): Promise<AddStepResult> {
  const check = checkCard({ words, placeId });
  if (!placeId || Object.keys(check.fields).length > 0) {
    return { ok: false, code: "invalid", fields: check.fields };
  }

  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const existing = await product
      .selectFrom("tasks")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();
    if (existing) {
      if (existing.last_change_id !== changeId) return { ok: false, code: "changed" };
      return { ok: true, created: false, task: await taskDetailFor(product, existing) };
    }

    const project = await findProject(product, projectId);
    if (!project) return { ok: false, code: "not_found" };
    if (project.state !== "active") return { ok: false, code: "project_not_active" };
    if (!(await hasPlace(product, placeId))) return { ok: false, code: "place_not_found" };

    const inserted = await product
      .insertInto("tasks")
      .values({
        id,
        account_id: accountId,
        words: oneLine(words),
        note: "",
        state: "ready",
        place_id: placeId,
        ready_since: now,
        done_at: null,
        last_change_id: changeId,
        words_before_sort: null,
        note_before_sort: null,
        with_whom: null,
        handed_over_on: null,
        state_before_trash: null,
        trashed_at: null,
        project_id: projectId,
        trashed_with_project: false,
        created_at: now,
        updated_at: now,
      })
      // Another account could hold this ID, and it would be invisible here.
      .onConflict((conflict) => conflict.column("id").doNothing())
      .returningAll()
      .executeTakeFirst();
    if (!inserted) return { ok: false, code: "changed" };
    return { ok: true, created: true, task: await taskDetailFor(product, inserted) };
  });
}
