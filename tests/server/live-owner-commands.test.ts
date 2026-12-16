import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

let real: TestDatabase;
let root: string;
let accountA: string;
let accountB: string;
const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

async function setupRoot(dbPort?: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "taskapp-live-owner-"));
  const config = real.config;
  await writeFile(
    join(dir, "runtime.env"),
    [
      "APP_COPY=live",
      "APP_PORT=4321",
      "APP_ORIGINS=https://live.example:10444",
      "DB_HOST=127.0.0.1",
      `DB_PORT=${dbPort ?? config.DB_PORT}`,
      `DB_NAME=${config.DB_NAME}`,
      `DB_ACCOUNTS_PASSWORD=${config.DB_ACCOUNTS_PASSWORD}`,
      `DB_PRODUCT_PASSWORD=${config.DB_PRODUCT_PASSWORD}`,
      "",
    ].join("\n"),
  );
  await writeFile(
    join(dir, "admin.env"),
    [
      `DB_OWNER_PASSWORD=${config.DB_OWNER_PASSWORD}`,
      "DB_SUPERUSER_PASSWORD=not-used-locally",
      `LIVE_SOURCE=${process.cwd()}`,
      "",
    ].join("\n"),
  );
  await symlink(process.cwd(), join(dir, "current"));
  return dir;
}

function runLive(args: string[], input?: string, liveRoot = root) {
  return spawnSync("bash", ["scripts/live.sh", ...args], {
    cwd: process.cwd(),
    env: { ...process.env, LIVE_ROOT: liveRoot },
    ...(input === undefined ? {} : { input }),
    encoding: "utf8",
  });
}

beforeAll(async () => {
  real = await createTestDatabase();
  root = await setupRoot();
  const now = new Date("2026-12-15T09:00:00Z");
  for (const [email, set] of [
    ["live-command-a@example.com", (id: string) => (accountA = id)],
    ["live-command-b@example.com", (id: string) => (accountB = id)],
  ] as const) {
    const id = randomUUID();
    set(id);
    await real
      .as("owner")
      .insertInto("accounts")
      .values({
        id,
        email,
        email_key: email,
        password_hash: "scrypt$4$8$1$a$b",
        time_zone: "UTC",
        created_at: now,
        updated_at: now,
      })
      .execute();
  }
}, 60_000);

afterAll(async () => {
  await real.drop();
  await rm(root, { recursive: true, force: true });
});

test("AC-008.7 the reset-link command uses the live database and address while the service is stopped", async () => {
  const result = runLive(["password-link", "--", "live-command-a@example.com"], undefined, root);
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain("Copy: live");
  const line = result.stdout.split("\n").find((part) => part.startsWith("Link: "));
  expect(line).toBeDefined();
  const link = (line ?? "").slice("Link: ".length).trim();
  expect(link).toMatch(/^https:\/\/live\.example:10444\/new-password#/);
  const secret = link.slice(link.indexOf("#") + 1);
  const rows = await real
    .as("owner")
    .selectFrom("password_links")
    .selectAll()
    .where("account_id", "=", accountA)
    .execute();
  expect(rows).toHaveLength(1);
  expect(rows[0]?.secret_hash).toEqual(createHash("sha256").update(secret).digest());
});

test("AC-008.7 the remove command changes only the live account and keeps the preview refusal wording", async () => {
  const result = runLive(
    ["remove-account", "--", "live-command-a@example.com"],
    "live-command-a@example.com\n",
    root,
  );
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain("Everything in this account will be gone for good.");
  expect(result.stdout).toContain("Account removed.");
  const left = await real.as("owner").selectFrom("accounts").select("id").execute();
  expect(left).toEqual([{ id: accountB }]);

  const missing = runLive(["remove-account", "--", "nobody-live@example.com"], "", root);
  expect(missing.status).toBe(1);
  expect(missing.stderr.trim()).toBe("No account has that email.");

  const linkMissing = runLive(["password-link", "--", "nobody-live@example.com"], undefined, root);
  expect(linkMissing.status).toBe(1);
  expect(linkMissing.stderr.trim()).toBe("No account has that email.");
});

test("AC-008.7 an unavailable live database gets one plain refusal", async () => {
  const unavailable = await setupRoot("1");
  cleanups.push(async () => rm(unavailable, { recursive: true, force: true }));
  for (const args of [
    ["password-link", "--", "live-command-b@example.com"],
    ["remove-account", "--", "live-command-b@example.com"],
  ]) {
    const result = runLive(args, "live-command-b@example.com\n", unavailable);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    expect(result.stderr).toMatch(/Couldn't reach the database/);
    expect(result.stderr).not.toMatch(/\n\s+at /);
  }
});
