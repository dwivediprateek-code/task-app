import { type Kysely, sql } from "kysely";
import type { ProductTables } from "./tables.ts";

/**
 * Design, "Taking turns": every change to a task or a project first takes one lock for the account,
 * so finishing a project and adding a step to it can't leave a Ready task in a finished project.
 * It ends with the transaction, and never makes another account wait.
 */
export async function takeTurn(product: Kysely<ProductTables>): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(current_account()::text, 4))`.execute(
    product,
  );
}
