import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import type { Tables } from "../../src/server/db/tables.ts";
import {
  changeSubject,
  hashPassword,
  type PasswordHasher,
  passwordHasher,
  readSession,
  signInSubject,
  signUp,
  verifyPassword,
} from "../../src/server/features/accounts/index.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const cookieName = "__Host-taskapp-preview";
const now = new Date("2026-12-15T12:00:00Z");

let real: TestDatabase;
let database: Database;
let owner: Kysely<Tables>;

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
  owner = real.as("owner");
});
afterAll(async () => {
  await database.close();
  await real.drop();
});

type Run = { code: number | null; stdout: string; stderr: string };

function baseEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    APP_COPY: "preview",
    APP_PORT: "4311",
    APP_ORIGINS: "https://taskapp.test",
    PREVIEW_LINK: "",
    DB_HOST: real.config.DB_HOST,
    DB_PORT: String(real.config.DB_PORT),
    DB_NAME: real.config.DB_NAME,
    DB_OWNER_PASSWORD: real.config.DB_OWNER_PASSWORD,
    DB_ACCOUNTS_PASSWORD: real.config.DB_ACCOUNTS_PASSWORD,
    DB_PRODUCT_PASSWORD: real.config.DB_PRODUCT_PASSWORD,
    ...overrides,
  };
}

function runRemove(args: string[], env: Record<string, string> = {}, input = ""): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "node_modules/.bin/tsx",
      ["src/server/commands/remove-account.ts", ...args],
      { cwd: process.cwd(), env: baseEnv(env), stdio: ["pipe", "pipe", "pipe"] },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

type Account = { id: string; email: string; token: string };

async function createAccount(email: string): Promise<Account> {
  const result = await signUp({
    accounts: database.accounts,
    hasher: passwordHasher,
    passwordCost: 4,
    now,
    email,
    password: "correct horse",
    timeZone: "UTC",
  });
  if (!result.ok) throw new Error(`could not create ${email}`);
  return { id: result.account.id, email: result.account.email, token: result.token };
}

async function addFullContent(account: Account) {
  const taskId = randomUUID();
  const projectId = randomUUID();
  const resetId = randomUUID();
  const secretHash = createHash("sha256").update(`link-for-${account.email}`).digest();
  const place = await owner
    .selectFrom("places")
    .select("id")
    .where("account_id", "=", account.id)
    .orderBy("position")
    .executeTakeFirstOrThrow();
  await owner
    .insertInto("projects")
    .values({
      id: projectId,
      account_id: account.id,
      name: "A project to lose",
      done_when: "",
      state: "active",
      state_before_trash: null,
      finished_at: null,
      trashed_at: null,
      last_change_id: randomUUID(),
      last_looked_at: null,
      created_at: now,
      updated_at: now,
    })
    .execute();
  await owner
    .insertInto("tasks")
    .values({
      id: taskId,
      account_id: account.id,
      words: "A task to lose",
      note: "",
      state: "ready",
      place_id: place.id,
      ready_since: now,
      done_at: null,
      last_change_id: null,
      words_before_sort: null,
      note_before_sort: null,
      with_whom: null,
      handed_over_on: null,
      state_before_trash: null,
      trashed_at: null,
      project_id: projectId,
      trashed_with_project: false,
      due_on: null,
      bring_back_on: null,
      last_looked_at: null,
      created_at: now,
      updated_at: now,
    })
    .execute();
  await owner
    .insertInto("resets")
    .values({
      id: resetId,
      account_id: account.id,
      started_at: now,
      results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
      finished_at: null,
      week_starts_on: null,
    })
    .execute();
  await owner
    .insertInto("reset_items")
    .values([
      {
        account_id: account.id,
        reset_id: resetId,
        step: 4,
        position: 0,
        task_id: taskId,
        project_id: null,
        answered_at: null,
      },
      {
        account_id: account.id,
        reset_id: resetId,
        step: 5,
        position: 1,
        task_id: null,
        project_id: projectId,
        answered_at: null,
      },
    ])
    .execute();
  await owner
    .insertInto("reset_settings")
    .values({
      account_id: account.id,
      first_week_starts_on: "2026-12-13",
      dismissed_week_starts_on: null,
    })
    .execute();
  await owner
    .insertInto("reset_day_changes")
    .values({
      account_id: account.id,
      starts_on: "2026-12-21",
      day: 1,
      stretched_from: "2026-12-13",
      created_at: now,
    })
    .execute();
  await owner
    .insertInto("password_links")
    .values({
      account_id: account.id,
      secret_hash: secretHash,
      expires_at: new Date(now.getTime() + 60 * 60 * 1000),
    })
    .execute();
  await owner
    .insertInto("failed_tries")
    .values([
      { subject: signInSubject(account.email), tried_at: now },
      { subject: changeSubject(account.id), tried_at: now },
    ])
    .execute();
  return { taskId, projectId, resetId };
}

async function accountIdTables(): Promise<string[]> {
  const { rows } = await sql<{ name: string }>`
    select c.relname as name
    from pg_class c
    join pg_attribute a on a.attrelid = c.oid
    where c.relnamespace = 'public'::regnamespace
      and c.relkind = 'r'
      and a.attname = 'account_id'
      and a.attnum > 0
      and not a.attisdropped
    order by c.relname
  `.execute(owner);
  return rows.map((row) => row.name);
}

async function snapshot(accountId: string, tables: string[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const table of tables) {
    const { rows } = await sql<{ row: string }>`
      select row_to_json(t)::text as row from ${sql.table(table)} t
      where t.account_id = ${accountId}
      order by 1
    `.execute(owner);
    out[table] = rows.map((row) => row.row);
  }
  return out;
}

function triesFor(account: Account) {
  return owner
    .selectFrom("failed_tries")
    .select(["subject", "tried_at"])
    .where("subject", "in", [signInSubject(account.email), changeSubject(account.id)])
    .orderBy("subject")
    .orderBy("tried_at")
    .execute();
}

async function accountExists(accountId: string): Promise<boolean> {
  const row = await owner
    .selectFrom("accounts")
    .select("id")
    .where("id", "=", accountId)
    .executeTakeFirst();
  return !!row;
}

describe("AC-007.8 removing an account", () => {
  test("removing one full account leaves the other exactly the same and empties every table", async () => {
    const mine = await createAccount("remove-full-a@example.com");
    const other = await createAccount("remove-full-b@example.com");
    await addFullContent(mine);
    await addFullContent(other);

    const tables = await accountIdTables();
    expect(tables).toEqual(
      expect.arrayContaining([
        "password_links",
        "places",
        "projects",
        "reset_day_changes",
        "reset_items",
        "reset_settings",
        "resets",
        "sessions",
        "tasks",
      ]),
    );
    const beforeMine = await snapshot(mine.id, tables);
    for (const table of tables) {
      expect(
        beforeMine[table],
        `${table} should have something for the account removed`,
      ).not.toEqual([]);
    }
    const beforeOther = await snapshot(other.id, tables);
    const beforeOtherTries = await triesFor(other);
    expect(beforeOtherTries).not.toEqual([]);

    const removed = await runRemove([mine.email], {}, `${mine.email}\n`);
    expect(removed.code).toBe(0);
    expect(removed.stderr).toBe("");
    expect(removed.stdout).toContain("Copy: preview");
    expect(removed.stdout).toContain(`Account: ${mine.email}`);
    expect(removed.stdout).toContain("Everything in this account will be gone for good.");

    expect(await accountExists(mine.id)).toBe(false);
    const afterMine = await snapshot(mine.id, tables);
    for (const table of tables) expect(afterMine[table], table).toEqual([]);
    expect(await triesFor(mine)).toEqual([]);

    expect(await accountExists(other.id)).toBe(true);
    expect(await snapshot(other.id, tables)).toEqual(beforeOther);
    expect(await triesFor(other)).toEqual(beforeOtherTries);
    expect(await readSession(database.accounts, { token: mine.token, now })).toBeNull();

    // Signing up with the removed email starts a brand new, empty account.
    const again = await createAccount(mine.email);
    expect(again.id).not.toBe(mine.id);
    expect(
      await owner.selectFrom("tasks").select("id").where("account_id", "=", again.id).execute(),
    ).toEqual([]);
    expect(
      await owner.selectFrom("projects").select("id").where("account_id", "=", again.id).execute(),
    ).toEqual([]);
    expect(
      await owner.selectFrom("resets").select("id").where("account_id", "=", again.id).execute(),
    ).toEqual([]);
    const places = await owner
      .selectFrom("places")
      .select("name")
      .where("account_id", "=", again.id)
      .execute();
    expect(places).toHaveLength(5);
  });

  test("wrong email typed, an empty line, or closed input removes nothing", async () => {
    const mine = await createAccount("remove-nothing@example.com");
    await addFullContent(mine);
    const tables = await accountIdTables();
    const before = await snapshot(mine.id, tables);
    const beforeTries = await triesFor(mine);

    for (const input of ["wrong@example.com\n", "\n", ""]) {
      const result = await runRemove([mine.email], {}, input);
      expect(result.code).toBe(1);
      expect(result.stdout).toContain("Everything in this account will be gone for good.");
      expect(result.stdout).toContain("Nothing was removed.");
      expect(await accountExists(mine.id)).toBe(true);
      expect(await snapshot(mine.id, tables)).toEqual(before);
      expect(await triesFor(mine)).toEqual(beforeTries);
    }
  });

  test("stopping the command before typing removes nothing", async () => {
    const mine = await createAccount("remove-stopped@example.com");
    await addFullContent(mine);
    const tables = await accountIdTables();
    const before = await snapshot(mine.id, tables);

    const child = spawn(
      "node_modules/.bin/tsx",
      ["src/server/commands/remove-account.ts", mine.email],
      { cwd: process.cwd(), env: baseEnv(), stdio: ["pipe", "pipe", "pipe"] },
    );
    let stdout = "";
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no prompt: ${stdout}`)), 10_000);
      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
        if (stdout.includes("Everything in this account will be gone for good.")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.on("error", reject);
    });
    child.kill("SIGTERM");
    await new Promise<void>((resolve) => child.on("close", () => resolve()));

    expect(await accountExists(mine.id)).toBe(true);
    expect(await snapshot(mine.id, tables)).toEqual(before);
  });

  test("an unknown email or no email says so and exits 1 without asking", async () => {
    const unknown = await runRemove(["nobody-remove@example.com"], {}, "");
    expect(unknown.code).toBe(1);
    expect(unknown.stdout).toBe("");
    expect(unknown.stderr.trim()).toBe("No account has that email.");
    expect(unknown.stderr).not.toContain("Everything in this account");

    const noEmail = await runRemove([], {}, "");
    expect(noEmail.code).toBe(1);
    expect(noEmail.stdout).toBe("");
    expect(noEmail.stderr.trim().split("\n")).toHaveLength(1);
    expect(noEmail.stderr).not.toMatch(/\n\s+at /);

    const noDb = await runRemove(["remove-nothing@example.com"], { DB_PORT: "1" }, "");
    expect(noDb.code).toBe(1);
    expect(noDb.stdout).toBe("");
    expect(noDb.stderr.trim().split("\n")).toHaveLength(1);
    expect(noDb.stderr).not.toContain("Error:");
  });

  test("an open session gets 401 and signing up again starts empty", async () => {
    const server = await buildServer({
      database,
      config: { ...real.config, APP_ORIGINS: [origin] },
      now: () => now,
      passwordCost: 4,
    });
    try {
      const signedUp = await server.inject({
        method: "POST",
        url: "/api/accounts",
        headers: { origin },
        payload: {
          email: "remove-session@example.com",
          password: "correct horse",
          timeZone: "UTC",
        },
      });
      expect(signedUp.statusCode).toBe(201);
      const token = signedUp.cookies.find(({ name }) => name === cookieName)?.value ?? "";
      const accountId = signedUp.json().account.id as string;
      await addFullContent({ id: accountId, email: "remove-session@example.com", token });

      const before = await server.inject({
        method: "GET",
        url: "/api/session",
        headers: { cookie: `${cookieName}=${token}` },
      });
      expect(before.json().account.id).toBe(accountId);

      const removed = await runRemove(
        ["remove-session@example.com"],
        {},
        "remove-session@example.com\n",
      );
      expect(removed.code).toBe(0);

      const after = await server.inject({
        method: "GET",
        url: "/api/session",
        headers: { cookie: `${cookieName}=${token}` },
      });
      expect(after.json()).toEqual({ account: null });

      const refused = await server.inject({
        method: "GET",
        url: "/api/places",
        headers: {
          cookie: `${cookieName}=${token}`,
          "taskapp-account": accountId,
        },
      });
      expect(refused.statusCode).toBe(401);
      expect(refused.json()).toEqual({ code: "signed_out" });

      const again = await server.inject({
        method: "POST",
        url: "/api/accounts",
        headers: { origin },
        payload: {
          email: "remove-session@example.com",
          password: "correct horse",
          timeZone: "UTC",
        },
      });
      expect(again.statusCode).toBe(201);
      const newId = again.json().account.id as string;
      expect(newId).not.toBe(accountId);

      const tables = await accountIdTables();
      const fresh = await snapshot(newId, tables);
      expect(fresh["tasks"]).toEqual([]);
      expect(fresh["projects"]).toEqual([]);
      expect(fresh["resets"]).toEqual([]);
      expect(fresh["reset_items"]).toEqual([]);
      expect(fresh["reset_settings"]).toEqual([]);
      expect(fresh["password_links"]).toEqual([]);
      expect(fresh["places"]).toHaveLength(5);
      expect(fresh["sessions"]).toHaveLength(1);
    } finally {
      await server.close();
    }
  });

  test("a sign-in under way during the removal says the details don't match and leaves no session", async () => {
    const gate: { entered: () => void; release: () => void } = {
      entered: () => undefined,
      release: () => undefined,
    };
    const entered = new Promise<void>((resolve) => {
      gate.entered = () => resolve();
    });
    const held = new Promise<void>((resolve) => {
      gate.release = () => resolve();
    });
    const hasher: PasswordHasher = {
      hash: (password, cost) => hashPassword(password, cost),
      async verify(password, stored) {
        if (password === "correct horse") {
          gate.entered();
          await held;
        }
        return verifyPassword(password, stored);
      },
    };
    const server = await buildServer({
      database,
      config: { ...real.config, APP_ORIGINS: [origin] },
      now: () => now,
      passwordCost: 4,
      hasher,
    });
    try {
      const signedUp = await server.inject({
        method: "POST",
        url: "/api/accounts",
        headers: { origin },
        payload: {
          email: "remove-sign-in@example.com",
          password: "correct horse",
          timeZone: "UTC",
        },
      });
      expect(signedUp.statusCode).toBe(201);
      const accountId = signedUp.json().account.id as string;

      const pendingSignIn = server.inject({
        method: "POST",
        url: "/api/session",
        headers: { origin },
        payload: { email: "remove-sign-in@example.com", password: "correct horse" },
      });
      await entered;

      const removed = await runRemove(
        ["remove-sign-in@example.com"],
        {},
        "remove-sign-in@example.com\n",
      );
      expect(removed.code).toBe(0);
      gate.release();

      const answered = await pendingSignIn;
      expect(answered.statusCode).toBe(401);
      expect(answered.json()).toEqual({ code: "wrong_details" });
      expect(answered.headers["set-cookie"]).toBeUndefined();
      expect(
        await owner
          .selectFrom("sessions")
          .select("id")
          .where("account_id", "=", accountId)
          .execute(),
      ).toEqual([]);
      expect(
        await owner
          .selectFrom("failed_tries")
          .select("id")
          .where("subject", "=", signInSubject("remove-sign-in@example.com"))
          .execute(),
      ).toEqual([]);
    } finally {
      await server.close();
    }
  });
});
