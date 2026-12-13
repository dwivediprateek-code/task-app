import { type Kysely, sql } from "kysely";
import type { Config } from "../config.ts";
import { connect } from "./connect.ts";
import type { AccountsTables, ProductTables } from "./tables.ts";

/**
 * The two working connections, kept here so nothing else can hand out a product connection
 * without naming an account first (R-002). See specs/architecture.md#how-accounts-are-kept-apart-r-002.
 */
export type Database = {
  /** Sign-in and sign-up. Can't read tasks. */
  readonly accounts: Kysely<AccountsTables>;
  /** Runs product work with the database showing only this account's rows. */
  withAccount: <T>(
    accountId: string,
    work: (product: Kysely<ProductTables>) => Promise<T>,
  ) => Promise<T>;
  isUp: () => Promise<boolean>;
  close: () => Promise<void>;
};

export function openDatabase(config: Config): Database {
  // The table types are narrower than the shared ones; connect opens all of them.
  const accounts = connect(config, "accounts") as unknown as Kysely<AccountsTables>;
  const product = connect(config, "product") as unknown as Kysely<ProductTables>;

  return {
    accounts,
    async withAccount(accountId, work) {
      return product.transaction().execute(async (transaction) => {
        // A reused connection must never keep the previous account's name.
        await sql`select set_config('app.account_id', ${accountId}, true)`.execute(transaction);
        return work(transaction);
      });
    },
    async isUp() {
      try {
        await sql`select 1`.execute(product);
        return true;
      } catch {
        return false;
      }
    },
    async close() {
      await Promise.all([accounts.destroy(), product.destroy()]);
    },
  };
}
