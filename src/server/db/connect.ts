import { Kysely, PostgresDialect } from "kysely";
import { Pool, types } from "pg";
import type { Config } from "../config.ts";
import type { Tables } from "./tables.ts";

/** Who we are to the database. See "How accounts are kept apart" in specs/architecture.md. */
export type DatabaseRole = "owner" | "accounts" | "product";

export type { Tables };

// A day is a day, not a moment. PostgreSQL's default parser would turn `date` into a Date in the
// computer's time zone; plain text keeps 2026-12-13 the same everywhere.
types.setTypeParser(1082, (value: string) => value);

export function connect(config: Config, role: DatabaseRole): Kysely<Tables> {
  const password = {
    owner: config.DB_OWNER_PASSWORD,
    accounts: config.DB_ACCOUNTS_PASSWORD,
    product: config.DB_PRODUCT_PASSWORD,
  }[role];
  if (!password) {
    throw new Error(`The ${role} database password is missing. Run with the admin settings file.`);
  }
  const pool = new Pool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: `taskapp_${role}`,
    password,
    connectionTimeoutMillis: 3000,
  });
  // Without a listener, losing an idle connection would stop the whole server.
  // The pool replaces it, and the next request reports any real problem.
  pool.on("error", () => undefined);
  return new Kysely<Tables>({ dialect: new PostgresDialect({ pool }) });
}
