import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

let real: TestDatabase;
let root: string;
let backups: string;
let accountId: string;
let backupFile: string;

function runLive(args: string[]): { status: number | null; stdout: string; stderr: string } {
  return spawnSync("bash", ["scripts/live.sh", ...args], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      LIVE_ROOT: root,
      LIVE_BACKUPS: backups,
      LIVE_DB_CONTAINER: "taskapp-dev-db",
    },
    encoding: "utf8",
  });
}

async function countAccounts(): Promise<number> {
  const rows = await real.as("owner").selectFrom("accounts").select("id").execute();
  return rows.length;
}

beforeAll(async () => {
  real = await createTestDatabase();
  root = await mkdtemp(join(tmpdir(), "taskapp-live-backup-root-"));
  backups = await mkdtemp(join(tmpdir(), "taskapp-live-backup-files-"));
  const config = real.config;
  await writeFile(
    join(root, "runtime.env"),
    [
      "APP_COPY=live",
      "APP_PORT=4321",
      "APP_ORIGINS=https://live.example:10444",
      "DB_HOST=127.0.0.1",
      `DB_PORT=${config.DB_PORT}`,
      `DB_NAME=${config.DB_NAME}`,
      `DB_ACCOUNTS_PASSWORD=${config.DB_ACCOUNTS_PASSWORD}`,
      `DB_PRODUCT_PASSWORD=${config.DB_PRODUCT_PASSWORD}`,
      "",
    ].join("\n"),
  );
  await writeFile(
    join(root, "admin.env"),
    [
      `DB_OWNER_PASSWORD=${config.DB_OWNER_PASSWORD}`,
      "DB_SUPERUSER_PASSWORD=not-used-locally",
      "",
    ].join("\n"),
  );
  accountId = randomUUID();
  const now = new Date("2026-12-15T09:00:00Z");
  await real
    .as("owner")
    .insertInto("accounts")
    .values({
      id: accountId,
      email: "backup@example.com",
      email_key: "backup@example.com",
      password_hash: "scrypt$4$8$1$a$b",
      time_zone: "UTC",
      created_at: now,
      updated_at: now,
    })
    .execute();
}, 60_000);

afterAll(async () => {
  await real.drop();
  await rm(root, { recursive: true, force: true });
  await rm(backups, { recursive: true, force: true });
});

test("AC-008.3 a copy is made, checked and is owner-only", async () => {
  const result = runLive(["backup", "test"]);
  expect(result.status, result.stderr).toBe(0);
  const line = result.stdout
    .split("\n")
    .find((part) => part.startsWith("live: copied the database to "));
  expect(line).toBeDefined();
  backupFile = (line ?? "").slice("live: copied the database to ".length).trim();
  expect((await stat(backupFile)).mode & 0o777).toBe(0o600);
  expect((await stat(backupFile)).size).toBeGreaterThan(0);
  expect(result.stdout + result.stderr).not.toContain(real.config.DB_OWNER_PASSWORD);
  expect(result.stdout + result.stderr).not.toContain(real.config.DB_ACCOUNTS_PASSWORD);

  const checked = runLive(["check-backup", backupFile]);
  expect(checked.status, checked.stderr).toBe(0);
  expect(checked.stdout).toMatch(/readable/);
});

test("AC-008.3 a corrupt copy is refused and changes nothing", async () => {
  const bad = join(backups, "bad.dump");
  await writeFile(bad, "not a database copy");
  const checked = runLive(["check-backup", bad]);
  expect(checked.status).toBe(1);
  expect(checked.stderr.trim().split("\n")).toHaveLength(1);
  const restored = runLive(["restore", bad]);
  expect(restored.status).toBe(1);
  expect(await countAccounts()).toBe(1);
});

test("AC-008.3 a valid copy that does not match the live data is refused", async () => {
  const extraId = randomUUID();
  const now = new Date("2026-12-15T09:00:00Z");
  await real
    .as("owner")
    .insertInto("accounts")
    .values({
      id: extraId,
      email: "backup-extra@example.com",
      email_key: "backup-extra@example.com",
      password_hash: "scrypt$4$8$1$a$b",
      time_zone: "UTC",
      created_at: now,
      updated_at: now,
    })
    .execute();
  try {
    const checked = runLive(["check-backup", backupFile]);
    expect(checked.status).toBe(1);
    expect(checked.stderr.trim().split("\n")).toHaveLength(1);
    expect(checked.stderr).toMatch(/does not match the live data/);
  } finally {
    await real.as("owner").deleteFrom("accounts").where("id", "=", extraId).execute();
  }
});

test("AC-008.4 a leftover restore-check database is removed", async () => {
  const stale = "test_live_restore_999999_1";
  spawnSync("docker", [
    "exec",
    "taskapp-dev-db",
    "dropdb",
    "-U",
    "postgres",
    "--if-exists",
    "--force",
    stale,
  ]);
  spawnSync("docker", [
    "exec",
    "taskapp-dev-db",
    "createdb",
    "-U",
    "postgres",
    "-O",
    "taskapp_owner",
    stale,
  ]);
  const checked = runLive(["check-backup", backupFile]);
  expect(checked.status, checked.stderr).toBe(0);
  const found = spawnSync(
    "docker",
    [
      "exec",
      "taskapp-dev-db",
      "psql",
      "-qXAt",
      "-U",
      "postgres",
      "-c",
      `select datname from pg_database where datname = '${stale}'`,
    ],
    { encoding: "utf8" },
  ).stdout.trim();
  expect(found).toBe("");
});

test("AC-008.4 restore puts the database back as it was", async () => {
  await real.as("owner").deleteFrom("accounts").where("id", "=", accountId).execute();
  expect(await countAccounts()).toBe(0);

  const restored = runLive(["restore", backupFile]);
  expect(restored.status, restored.stderr).toBe(0);
  expect(restored.stdout).toMatch(/restored/);
  const rows = await real.as("owner").selectFrom("accounts").select("email").execute();
  expect(rows).toEqual([{ email: "backup@example.com" }]);
});

test("AC-008.3 pruning keeps the last 10 and never the newest", async () => {
  for (let i = 1; i <= 12; i += 1) {
    const name = `20000101T000000${String(i).padStart(3, "0")}Z-old-${i}.dump`;
    await copyFile(backupFile, join(backups, name));
  }
  const pruned = runLive(["prune-backups"]);
  expect(pruned.status, pruned.stderr).toBe(0);
  const left = (await readdir(backups)).filter((name) => name.endsWith(".dump")).sort();
  expect(left).toHaveLength(10);
  expect(left).toContain(backupFile.split("/").pop());
});
