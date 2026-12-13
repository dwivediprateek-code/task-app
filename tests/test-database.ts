import { randomBytes } from "node:crypto";
import { type Kysely, sql } from "kysely";
import { type Config, readConfig } from "../src/server/config.ts";
import { connect, type DatabaseRole, type Tables } from "../src/server/db/connect.ts";
import { migrate } from "../src/server/db/migrate.ts";

/** Tests delete things, so they may only touch databases made for them. */
export function refuseRealDatabase(name: string): void {
  if (!/^test_[a-z0-9_]+$/.test(name)) {
    throw new Error(`Tests may only use databases named test_..., not "${name}"`);
  }
}

export type TestDatabase = {
  config: Config;
  as: (role: DatabaseRole) => Kysely<Tables>;
  drop: () => Promise<void>;
};

/**
 * Closing a pool's sockets can take a moment to reach the server, especially when several test
 * files run at once. Dropping without `force` needs no permission to end another role's session.
 */
async function dropDatabase(admin: Kysely<Tables>, name: string): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      await sql`drop database if exists ${sql.id(name)}`.execute(admin);
      return;
    } catch (error) {
      // 55006: someone is still connected. Give their closing socket a moment.
      if ((error as { code?: string }).code !== "55006") throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  throw new Error(`could not drop ${name}: it is still in use`);
}

/** A fresh, migrated database that nothing else uses. */
export async function createTestDatabase(
  name = `test_${randomBytes(6).toString("hex")}`,
): Promise<TestDatabase> {
  refuseRealDatabase(name);
  const real = readConfig();
  const config: Config = { ...real, DB_NAME: name };
  const admin = connect(real, "owner");
  await dropDatabase(admin, name);
  await sql`create database ${sql.id(name)}`.execute(admin);

  const open: Kysely<Tables>[] = [];
  const as = (role: DatabaseRole) => {
    const connection = connect(config, role);
    open.push(connection);
    return connection;
  };
  await migrate(as("owner"));

  return {
    config,
    as,
    async drop() {
      await Promise.all(open.map((connection) => connection.destroy()));
      await dropDatabase(admin, name);
      await admin.destroy();
    },
  };
}
