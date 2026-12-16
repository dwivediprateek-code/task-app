import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { statSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const suffix = randomBytes(4).toString("hex");
const container = `test_live_db_${suffix}`;
const volume = `test_live_vol_${suffix}`;
const database = `test_live_data_${suffix}`;
let root = "";
let backups = "";
let port = 0;

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => probe.once("listening", () => resolve()));
  const address = probe.address();
  probe.close();
  if (!address || typeof address === "string") throw new Error("No port");
  return address.port;
}

function env(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    LIVE_ROOT: root,
    LIVE_BACKUPS: backups,
    LIVE_DB_CONTAINER: container,
    LIVE_DB_VOLUME: volume,
    LIVE_DB_PORT: String(port),
    LIVE_DB_NAME: database,
    LIVE_ORIGIN: "https://live.example:10444",
    LIVE_APP_PORT: "4320",
  };
}

function run(): { status: number | null; stdout: string; stderr: string } {
  return spawnSync("bash", ["scripts/live-db.sh", "up"], {
    cwd: process.cwd(),
    env: env(),
    encoding: "utf8",
  });
}

function docker(...args: string[]): string {
  const result = spawnSync("docker", args, { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout;
}

async function envFile(name: string): Promise<string> {
  return readFile(join(root, name), "utf8");
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "taskapp-live-db-"));
  backups = await mkdtemp(join(tmpdir(), "taskapp-live-backups-"));
  port = await freePort();
  const result = run();
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
}, 60_000);

afterAll(async () => {
  spawnSync("docker", ["rm", "-f", container], { stdio: "ignore" });
  spawnSync("docker", ["volume", "rm", "-f", volume], { stdio: "ignore" });
  await rm(root, { recursive: true, force: true });
  await rm(backups, { recursive: true, force: true });
}, 30_000);

test("AC-008.5 the live settings files are owner-only and split", async () => {
  const runtime = await envFile("runtime.env");
  const admin = await envFile("admin.env");
  expect(statSync(root).mode & 0o777).toBe(0o700);
  expect(statSync(backups).mode & 0o777).toBe(0o700);
  expect(statSync(join(root, "runtime.env")).mode & 0o777).toBe(0o600);
  expect(statSync(join(root, "admin.env")).mode & 0o777).toBe(0o600);
  expect(runtime).toContain("APP_COPY=live");
  expect(runtime).toContain("APP_PORT=4320");
  expect(runtime).toContain("APP_ORIGINS=https://live.example:10444");
  expect(runtime).toContain(`DB_NAME=${database}`);
  expect(runtime).toContain("DB_ACCOUNTS_PASSWORD=");
  expect(runtime).toContain("DB_PRODUCT_PASSWORD=");
  expect(runtime).not.toContain("DB_OWNER_PASSWORD");
  expect(runtime).not.toContain("DB_SUPERUSER_PASSWORD");
  expect(admin).toContain("DB_OWNER_PASSWORD=");
  expect(admin).toContain("DB_SUPERUSER_PASSWORD=");
});

test("AC-008.2 the live database is its own running container with its roles", () => {
  expect(docker("inspect", "-f", "{{.State.Running}}", container).trim()).toBe("true");
  expect(docker("volume", "inspect", volume)).toContain(volume);
  const roles = docker(
    "exec",
    "-i",
    container,
    "psql",
    "-qXAt",
    "-U",
    "postgres",
    "-c",
    "select rolname from pg_roles where rolname like 'taskapp_%' order by rolname",
  )
    .trim()
    .split("\n");
  expect(roles).toEqual(["taskapp_accounts", "taskapp_owner", "taskapp_product"]);
  const found = docker(
    "exec",
    "-i",
    container,
    "psql",
    "-qXAt",
    "-U",
    "postgres",
    "-c",
    `select datname from pg_database where datname = '${database}'`,
  );
  expect(found).toContain(database);
});

test("AC-008.2 running the setup again keeps the container and secrets", async () => {
  const before = [await envFile("runtime.env"), await envFile("admin.env")];
  const id = docker("inspect", "-f", "{{.Id}}", container).trim();
  const again = run();
  expect(again.status, `${again.stdout}\n${again.stderr}`).toBe(0);
  expect(docker("inspect", "-f", "{{.Id}}", container).trim()).toBe(id);
  expect([await envFile("runtime.env"), await envFile("admin.env")]).toEqual(before);
});

test("AC-008.5 the setup does not print a secret", async () => {
  const result = run();
  const admin = await readFile(join(root, "admin.env"), "utf8");
  for (const line of admin.split("\n")) {
    const value = line.slice(line.indexOf("=") + 1);
    if (line.includes("PASSWORD=") && value)
      expect(result.stdout + result.stderr).not.toContain(value);
  }
});
