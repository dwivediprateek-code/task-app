import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const suffix = randomBytes(4).toString("hex");
const container = `test_live_install_db_${suffix}`;
const volume = `test_live_install_vol_${suffix}`;
const database = `test_live_install_data_${suffix}`;
let root = "";
let backups = "";
let source = "";
let fakeBin = "";
let unitPath = "";
let port = 0;
let sha = "";

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => probe.once("listening", () => resolve()));
  const address = probe.address();
  probe.close();
  if (!address || typeof address === "string") throw new Error("No port");
  return address.port;
}

function git(args: string[]): string {
  const result = spawnSync("git", args, { cwd: source, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

function env(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    LIVE_ROOT: root,
    LIVE_BACKUPS: backups,
    LIVE_SERVICE: "taskapp-live",
    LIVE_DB_CONTAINER: container,
    LIVE_DB_VOLUME: volume,
    LIVE_DB_PORT: String(port),
    LIVE_DB_NAME: database,
    LIVE_APP_PORT: "4321",
    LIVE_ORIGIN: "https://live.example:10444",
    LIVE_SOURCE: source,
    LIVE_UNIT_PATH: unitPath,
    LIVE_HEALTH_TRIES: "1",
    LIVE_HEALTH_URL: "http://127.0.0.1:4321/api/health",
    PATH: `${fakeBin}:${process.env["PATH"] ?? ""}`,
    FAKE_LOG: join(fakeBin, "calls"),
    FAKE_HEALTH_OK: join(root, "health-ok"),
    FAKE_START_HOOK: join(fakeBin, "start-hook"),
    FAKE_TAILSCALE_LOG: join(fakeBin, "tailscale-calls"),
    FAKE_TAILSCALE_STATUS: join(fakeBin, "tailscale-status.json"),
  };
}

function docker(...args: string[]): string {
  const result = spawnSync("docker", args, { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout;
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "taskapp-live-install-root-"));
  backups = await mkdtemp(join(tmpdir(), "taskapp-live-install-backups-"));
  source = await mkdtemp(join(tmpdir(), "taskapp-live-install-source-"));
  fakeBin = await mkdtemp(join(tmpdir(), "taskapp-live-install-bin-"));
  unitPath = join(fakeBin, "taskapp-live.service");
  port = await freePort();

  git(["init", "-b", "main"]);
  git(["config", "user.email", "tests@example.com"]);
  git(["config", "user.name", "Tests"]);
  await writeFile(join(source, "README.md"), "first");
  git(["add", "README.md"]);
  git(["commit", "-m", "first"]);
  sha = git(["rev-parse", "HEAD"]);

  await writeFile(join(fakeBin, "calls"), "");
  await writeFile(
    join(fakeBin, "npm"),
    `#!/usr/bin/env bash
printf 'npm %s\\n' "$*" >> "$FAKE_LOG"
if [ "\${1:-}" = "ci" ]; then
  mkdir -p node_modules/.bin
  cat > node_modules/.bin/tsx <<'TSX'
#!/usr/bin/env bash
printf 'tsx %s\\n' "$*" >> "$FAKE_LOG"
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
if [ "\${1:-} \${2:-} \${3:-}" = "--user start taskapp-live" ] && [ -n "\${FAKE_START_HOOK:-}" ]; then
  "$FAKE_START_HOOK"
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
  await writeFile(
    join(fakeBin, "start-hook"),
    `#!/usr/bin/env bash
touch "$FAKE_HEALTH_OK"
`,
  );
  await writeFile(join(fakeBin, "loginctl"), `#!/usr/bin/env bash\necho yes\n`);
  await writeFile(join(fakeBin, "tailscale-calls"), "");
  await writeFile(join(fakeBin, "tailscale-status.json"), JSON.stringify({ Web: {} }));
  await writeFile(
    join(fakeBin, "tailscale"),
    `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAKE_TAILSCALE_LOG"
case "$1 $2" in
  "serve status") cat "$FAKE_TAILSCALE_STATUS" ;;
  "status --json") printf '%s\\n' '{"Self":{"DNSName":"live-host.tail.example."}}' ;;
  *) exit 0 ;;
esac
`,
  );
  for (const name of ["npm", "systemctl", "curl", "start-hook", "loginctl", "tailscale"]) {
    await chmod(join(fakeBin, name), 0o755);
  }
  await mkdir(join(root, "releases"), { recursive: true });

  const result = spawnSync("bash", ["scripts/live-install.sh"], {
    cwd: process.cwd(),
    env: env(),
    encoding: "utf8",
  });
  expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  expect(result.stdout).toContain("live: installed at https://live-host.tail.example:10444");
}, 60_000);

afterAll(async () => {
  spawnSync("docker", ["rm", "-f", container], { stdio: "ignore" });
  spawnSync("docker", ["volume", "rm", "-f", volume], { stdio: "ignore" });
  for (const dir of [root, backups, source, fakeBin]) {
    await rm(dir, { recursive: true, force: true });
  }
}, 30_000);

test("AC-008.1 and AC-008.2 install creates the live layout, unit, link and first release", async () => {
  expect((await stat(join(root, "livectl"))).mode & 0o777).toBe(0o700);
  const unit = await readFile(unitPath, "utf8");
  expect(unit).toContain(`WorkingDirectory=${root}/current`);
  expect(unit).toContain(`EnvironmentFile=${root}/runtime.env`);
  expect(unit).toContain(`ExecStart=${root}/current/node_modules/.bin/tsx src/server/main.ts`);
  expect(unit).toContain("StartLimitIntervalSec=30");
  expect(unit).toContain("StartLimitBurst=10");
  expect(await readlink(join(root, "current"))).toBe(`releases/${sha}`);
  expect(await readdir(join(root, "releases"))).toEqual([sha]);
  expect((await readdir(backups)).filter((name) => name.endsWith(".dump"))).toHaveLength(1);

  const calls = await readFile(join(fakeBin, "calls"), "utf8");
  expect(calls).toContain("systemctl --user daemon-reload");
  expect(calls).toContain("systemctl --user enable taskapp-live");
  expect(calls).toContain("systemctl --user start taskapp-live");
  const linkCalls = await readFile(join(fakeBin, "tailscale-calls"), "utf8");
  expect(linkCalls).toContain("serve --bg --https=10444 http://127.0.0.1:4320");
});

test("AC-008.2 the installed live database is running with the migrated readiness route", () => {
  expect(docker("inspect", "-f", "{{.State.Running}}", container).trim()).toBe("true");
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
