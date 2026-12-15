import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

let real: TestDatabase;
let source: string;
let oldSha: string;
let accountId: string;
const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

function git(args: string[], cwd = source): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

async function commitNew(): Promise<string> {
  await writeFile(join(source, "README.md"), randomUUID());
  git(["add", "README.md"]);
  git(["commit", "-m", "next"]);
  return git(["rev-parse", "HEAD"]);
}

type Live = {
  root: string;
  backups: string;
  healthFile: string;
  fakeBin: string;
  log: string;
  env: NodeJS.ProcessEnv;
};

async function setupLive(previousSha: string | null): Promise<Live> {
  const root = await mkdtemp(join(tmpdir(), "taskapp-live-update-root-"));
  const backups = await mkdtemp(join(tmpdir(), "taskapp-live-update-backups-"));
  const fakeBin = await mkdtemp(join(tmpdir(), "taskapp-live-update-bin-"));
  const healthFile = join(root, "health-ok");
  const log = join(fakeBin, "calls");
  cleanups.push(async () => {
    await rm(root, { recursive: true, force: true });
    await rm(backups, { recursive: true, force: true });
    await rm(fakeBin, { recursive: true, force: true });
  });
  const config = real.config;
  await mkdir(join(root, "releases"), { recursive: true });
  if (previousSha) {
    await mkdir(join(root, "releases", previousSha), { recursive: true });
    await symlink(`releases/${previousSha}`, join(root, "current"));
  }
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
      `LIVE_SOURCE=${source}`,
      "",
    ].join("\n"),
  );

  await writeFile(log, "");
  await writeFile(
    join(fakeBin, "npm"),
    `#!/usr/bin/env bash
printf 'npm %s\\n' "$*" >> "$FAKE_LOG"
if [ -n "\${FAKE_NPM_FAIL:-}" ]; then exit 1; fi
if [ -n "\${FAKE_LINT_FAIL:-}" ] && [[ " $* " == *" lint "* ]]; then exit 1; fi
if [ "\${1:-}" = "ci" ]; then
  mkdir -p node_modules/.bin
  cat > node_modules/.bin/tsx <<'TSX'
#!/usr/bin/env bash
printf 'tsx %s\\n' "$*" >> "$FAKE_LOG"
if [[ " $* " == *"migrate.ts"* ]]; then
  if [ -n "\${FAKE_MIGRATE_FAIL:-}" ]; then exit 1; fi
  if [ -n "\${FAKE_MIGRATE_CHANGES_DATA:-}" ]; then
    docker exec -e PGPASSWORD="$DB_OWNER_PASSWORD" "$LIVE_DB_CONTAINER" \\
      psql -qX -U taskapp_owner -d "$DB_NAME" -c 'delete from accounts' >/dev/null 2>&1 || exit 1
  fi
fi
exit 0
TSX
  chmod +x node_modules/.bin/tsx
elif [[ " $* " == *" build "* ]]; then
  mkdir -p dist/web
  printf '%s\\n' '<!doctype html>' > dist/web/index.html
fi
exit 0
`,
  );
  await writeFile(
    join(fakeBin, "systemctl"),
    `#!/usr/bin/env bash
printf 'systemctl %s\\n' "$*" >> "$FAKE_LOG"
if [ "\${1:-} \${2:-} \${3:-}" = "--user stop taskapp-live" ]; then
  if [ -n "\${FAKE_STOP_FAIL:-}" ]; then exit 1; fi
fi
if [ "\${1:-} \${2:-} \${3:-}" = "--user start taskapp-live" ]; then
  if [ -n "\${FAKE_SYSTEMCTL_FAIL_SHA:-}" ] && [[ "$(readlink "$LIVE_ROOT/current" 2>/dev/null || true)" == *"$FAKE_SYSTEMCTL_FAIL_SHA"* ]]; then
    exit 1
  fi
  if [ -n "\${FAKE_START_HOOK:-}" ]; then
    "$FAKE_START_HOOK"
  fi
fi
exit 0
`,
  );
  await writeFile(
    join(fakeBin, "curl"),
    `#!/usr/bin/env bash
if [ -f "$FAKE_HEALTH_OK" ]; then
  printf '%s\\n' '{"database":"connected"}'
  exit 0
fi
exit 22
`,
  );
  const hook = join(fakeBin, "start-hook");
  await chmod(join(fakeBin, "npm"), 0o755);
  await chmod(join(fakeBin, "systemctl"), 0o755);
  await chmod(join(fakeBin, "curl"), 0o755);
  await writeFile(
    hook,
    `#!/usr/bin/env bash
current="$(readlink "$LIVE_ROOT/current" 2>/dev/null || true)"
if [ -n "\${FAKE_HEALTHY_SHA:-}" ] && [ "$current" = "releases/$FAKE_HEALTHY_SHA" ]; then
  touch "$FAKE_HEALTH_OK"
else
  rm -f "$FAKE_HEALTH_OK"
fi
`,
  );
  await chmod(hook, 0o755);

  return {
    root,
    backups,
    healthFile,
    fakeBin,
    log,
    env: {
      ...process.env,
      LIVE_ROOT: root,
      LIVE_BACKUPS: backups,
      LIVE_DB_CONTAINER: "taskapp-dev-db",
      LIVE_HEALTH_TRIES: "1",
      LIVE_HEALTH_URL: "http://127.0.0.1:4321/api/health",
      PATH: `${fakeBin}:${process.env["PATH"] ?? ""}`,
      FAKE_LOG: log,
      FAKE_HEALTH_OK: healthFile,
      FAKE_START_HOOK: hook,
    },
  };
}

function runUpdate(live: Live, extra: Record<string, string> = {}) {
  return spawnSync("bash", ["scripts/live-update.sh"], {
    cwd: process.cwd(),
    env: { ...live.env, ...extra },
    encoding: "utf8",
  });
}

async function accountCount(): Promise<number> {
  return (await real.as("owner").selectFrom("accounts").select("id").execute()).length;
}

async function current(live: Live): Promise<string> {
  const result = spawnSync("readlink", [join(live.root, "current")], { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : "";
}

beforeAll(async () => {
  real = await createTestDatabase();
  source = await mkdtemp(join(tmpdir(), "taskapp-live-source-"));
  git(["init", "-b", "main"]);
  git(["config", "user.email", "tests@example.com"]);
  git(["config", "user.name", "Tests"]);
  await writeFile(join(source, "README.md"), "first");
  git(["add", "README.md"]);
  git(["commit", "-m", "first"]);
  oldSha = git(["rev-parse", "HEAD"]);

  accountId = randomUUID();
  const now = new Date("2026-12-15T09:00:00Z");
  await real
    .as("owner")
    .insertInto("accounts")
    .values({
      id: accountId,
      email: "update@example.com",
      email_key: "update@example.com",
      password_hash: "scrypt$4$8$1$a$b",
      time_zone: "UTC",
      created_at: now,
      updated_at: now,
    })
    .execute();
}, 60_000);

afterAll(async () => {
  await real.drop();
  await rm(source, { recursive: true, force: true });
});

test("AC-008.3 and AC-008.4 a good update runs browser-free checks, builds, copies, switches and keeps the previous release", async () => {
  const live = await setupLive(oldSha);
  const next = await commitNew();
  const result = runUpdate(live, {
    FAKE_HEALTHY_SHA: next,
    LIVE_REF: "does-not-exist",
  });
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  expect(result.stdout).toContain(`live: updated to ${next}`);
  expect(result.stdout).toContain("live: copied the database to");
  expect(await current(live)).toBe(`releases/${next}`);
  expect((await readdir(join(live.root, "releases"))).sort()).toEqual([oldSha, next].sort());
  expect((await readdir(live.backups)).filter((name) => name.endsWith(".dump"))).toHaveLength(1);
  expect(await accountCount()).toBe(1);
  const calls = await readFile(live.log, "utf8");
  expect(calls).toContain("systemctl --user start taskapp-live");
  expect(calls).toContain("npm ci");
  expect(calls).toContain("npm run -s lint");
  expect(calls).toContain("npm run -s typecheck");
  expect(calls).toContain("npm run -s boundaries");
  expect(calls).toContain("npm run -s secrets");
  expect(calls).toContain("npm run build");
});

test("AC-008.4 a failed build leaves the running release and data untouched", async () => {
  const live = await setupLive(oldSha);
  await commitNew();
  const result = runUpdate(live, { FAKE_NPM_FAIL: "1" });
  expect(result.status).toBe(1);
  expect(result.stderr.trim()).toMatch(/did not build/);
  expect(result.stderr).toContain(oldSha);
  const buildLog = join(live.root, "last-update.log");
  expect(result.stderr).toContain(buildLog);
  expect((await stat(buildLog)).mode & 0o777).toBe(0o600);
  expect(await current(live)).toBe(`releases/${oldSha}`);
  expect(await accountCount()).toBe(1);
  const calls = await readFile(live.log, "utf8");
  expect(calls).not.toContain("systemctl --user stop");
});

test("AC-008.4 a failed stop leaves the current release and data untouched", async () => {
  const live = await setupLive(oldSha);
  await commitNew();
  const result = runUpdate(live, { FAKE_STOP_FAIL: "1" });
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/could not stop the live app/);
  expect(result.stderr).toContain(oldSha);
  expect(await current(live)).toBe(`releases/${oldSha}`);
  expect(await readdir(join(live.root, "releases"))).toEqual([oldSha]);
  expect(await accountCount()).toBe(1);
});

test("AC-008.4 a failed browser-free check leaves the running release and data untouched", async () => {
  const live = await setupLive(oldSha);
  const next = await commitNew();
  const result = runUpdate(live, { FAKE_LINT_FAIL: "1", FAKE_HEALTHY_SHA: next });
  expect(result.status).toBe(1);
  expect(result.stderr.trim()).toMatch(/did not build/);
  expect(result.stderr).toContain(oldSha);
  expect(await current(live)).toBe(`releases/${oldSha}`);
  expect(await accountCount()).toBe(1);
  const calls = await readFile(live.log, "utf8");
  expect(calls).not.toContain("systemctl --user stop");
});

test("AC-008.4 a failed build on first install leaves live stopped and says so", async () => {
  const live = await setupLive(null);
  const next = await commitNew();
  const result = runUpdate(live, { FAKE_LINT_FAIL: "1" });
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/did not build/);
  expect(result.stderr).toMatch(/no previous version/);
  expect(await current(live)).toBe("");
  expect(await readdir(join(live.root, "releases"))).not.toContain(next);
});

test("AC-008.4 a health failure restores the previous release and its data", async () => {
  const live = await setupLive(oldSha);
  const next = await commitNew();
  const result = runUpdate(live, {
    FAKE_HEALTHY_SHA: oldSha,
    FAKE_MIGRATE_CHANGES_DATA: "1",
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/update failed/);
  expect(await current(live)).toBe(`releases/${oldSha}`);
  expect(await accountCount()).toBe(1);
  expect((await readdir(join(live.root, "releases"))).sort()).toEqual(
    [oldSha, next].sort().filter((x) => x !== next),
  );
  expect((await readdir(live.backups)).filter((name) => name.endsWith(".dump"))).toHaveLength(1);
});

test("AC-008.4 if going back fails, live stays stopped and the copy is named", async () => {
  const live = await setupLive(oldSha);
  await commitNew();
  const result = runUpdate(live, {
    FAKE_HEALTHY_SHA: "",
    FAKE_SYSTEMCTL_FAIL_SHA: oldSha,
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/previous version did not start/);
  const backups = (await readdir(live.backups)).filter((name) => name.endsWith(".dump"));
  expect(backups).toHaveLength(1);
  expect(result.stderr).toContain(join(live.backups, backups[0] ?? ""));
});

test("AC-008.4 a second update while one is running is refused", async () => {
  const live = await setupLive(oldSha);
  const lockFile = join(live.root, "update.lock");
  const holder = spawn(
    "bash",
    ["-c", 'exec 9>"$1"; flock -n 9 || exit 1; echo locked; sleep 30', "_", lockFile],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  cleanups.push(async () => {
    holder.kill("SIGTERM");
  });
  await new Promise<void>((resolve, reject) => {
    holder.stdout.on("data", (chunk: Buffer) => {
      if (chunk.toString().includes("locked")) resolve();
    });
    holder.on("error", reject);
  });
  const result = runUpdate(live);
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/already running/);
  expect(await current(live)).toBe(`releases/${oldSha}`);
});

test("AC-008.4 a failed first install leaves live stopped and says so", async () => {
  const live = await setupLive(null);
  const next = await commitNew();
  const result = runUpdate(live, { FAKE_HEALTHY_SHA: "" });
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(/no previous version/);
  const backups = (await readdir(live.backups)).filter((name) => name.endsWith(".dump"));
  expect(backups).toHaveLength(1);
  expect(result.stderr).toContain(join(live.backups, backups[0] ?? ""));
  expect(await current(live)).toBe("");
  expect(await accountCount()).toBe(1);
  expect(await readdir(join(live.root, "releases"))).not.toContain(next);
});
