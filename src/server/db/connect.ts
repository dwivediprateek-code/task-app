import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import type { Config } from "../config.ts";

/** Who we are to the database. See "How accounts are kept apart" in specs/architecture.md. */
export type DatabaseRole = "owner" | "accounts" | "product";

// Feature 001 adds the first tables here.
export type Tables = Record<never, never>;

export function connect(config: Config, role: DatabaseRole): Kysely<Tables> {
  const password = {
    owner: config.DB_OWNER_PASSWORD,
    accounts: config.DB_ACCOUNTS_PASSWORD,
    product: config.DB_PRODUCT_PASSWORD,
  }[role];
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
