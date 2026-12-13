import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { type Kysely, sql } from "kysely";
import { type Migration, type MigrationProvider, Migrator } from "kysely/migration";
import type { Tables } from "./connect.ts";

const folder = join(import.meta.dirname, "../../../migrations");

/** Numbered SQL files. Everything after the "-- Undo" line says how to go back, and isn't run. */
const sqlFiles: MigrationProvider = {
  async getMigrations() {
    const names = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
    const migrations: Record<string, Migration> = {};
    for (const name of names) {
      if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(name)) {
        throw new Error(`${name} must look like 0002_add_places.sql`);
      }
      const [up, undo] = (await readFile(join(folder, name), "utf8")).split(/^-- Undo.*$/m);
      if (!up || undo === undefined) throw new Error(`${name} has no "-- Undo" part`);
      migrations[name] = {
        async up(db) {
          await sql.raw(up).execute(db);
        },
      };
    }
    return migrations;
  },
};

/** All or nothing: if one file fails, none of this run is kept. Returns what was applied. */
export async function migrate(owner: Kysely<Tables>): Promise<string[]> {
  const { error, results } = await new Migrator({
    db: owner,
    provider: sqlFiles,
  }).migrateToLatest();
  if (error) throw error;
  return (results ?? []).map((result) => result.migrationName);
}
