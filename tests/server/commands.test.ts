import { spawn } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import {
  checkPasswordLink,
  passwordHasher,
  signUp,
} from "../../src/server/features/accounts/index.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const hour = 60 * 60 * 1000;
const localWarning = "Opens only on this computer, because the private link is off.";

let real: TestDatabase;
let database: Database;

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
});
afterAll(async () => {
  await database.close();
  await real.drop();
});

type Run = { code: number | null; stdout: string; stderr: string };

function run(
  file: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd = process.cwd(),
): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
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
  });
}

function baseEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    APP_COPY: "preview",
    APP_PORT: "4311",
    APP_ORIGINS: "http://127.0.0.1:4310",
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

function runCommand(args: string[], env: Record<string, string> = {}) {
  return run(
    "node_modules/.bin/tsx",
    ["src/server/commands/password-link.ts", ...args],
    baseEnv(env),
  );
}

function runScript(args: string[], env: NodeJS.ProcessEnv) {
  return run("bash", ["scripts/password-link.sh", ...args], env);
}

async function makeAccount(email: string): Promise<void> {
  const result = await signUp({
    accounts: database.accounts,
    hasher: passwordHasher,
    passwordCost: 4,
    now: new Date("2026-12-15T12:00:00Z"),
    email,
    password: "correct horse",
    timeZone: "UTC",
  });
  expect(result.ok).toBe(true);
}

function linkOf(stdout: string): string {
  const line = stdout.split("\n").find((part) => part.startsWith("Link: "));
  if (!line) throw new Error(`no link in output: ${stdout}`);
  return line.slice("Link: ".length).trim();
}

function secretOf(link: string): string {
  const at = link.indexOf("#");
  if (at === -1) throw new Error(`no secret in ${link}`);
  return link.slice(at + 1);
}

async function fakeTailscale(web: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "taskapp-tailscale-"));
  const serveStatus = JSON.stringify(web);
  const script = `#!/usr/bin/env bash
if [ "\${1:-}" = "serve" ] && [ "\${2:-}" = "status" ]; then
  printf '%s\\n' '${serveStatus}'
elif [ "\${1:-}" = "status" ]; then
  printf '%s\\n' '{"Self":{"DNSName":"preview-host.tail.example."}}'
else
  exit 1
fi
`;
  const file = join(dir, "tailscale");
  await writeFile(file, script);
  await chmod(file, 0o755);
  return dir;
}

function withFakeBin(dir: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return { ...env, PATH: `${dir}:${process.env["PATH"] ?? ""}` };
}

describe("AC-007.4 the password-link command", () => {
  test("prints the copy, email, first https link and when it stops working", async () => {
    await makeAccount("command-one@example.com");
    const startedAt = Date.now();
    const result = await runCommand(["command-one@example.com"], {
      APP_ORIGINS: "http://127.0.0.1:4310,https://first.example:10443,https://second.example:10443",
      PREVIEW_LINK: "https://preview.example:10443",
    });
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    const lines = result.stdout.trimEnd().split("\n");
    expect(lines).toContain("Copy: preview");
    expect(lines).toContain("Email: command-one@example.com");
    expect(lines).not.toContain(localWarning);
    const link = linkOf(result.stdout);
    expect(link).toMatch(/^https:\/\/first\.example:10443\/new-password#[A-Za-z0-9_-]{43}$/);
    expect(lines).toContain(`Link: ${link}`);

    const stopsLine = lines.find((line) => line.startsWith("Stops working: "));
    expect(stopsLine).toBeDefined();
    const stops = new Date((stopsLine ?? "").slice("Stops working: ".length));
    expect(Number.isNaN(stops.getTime())).toBe(false);
    expect(stops.getTime()).toBeGreaterThan(startedAt);
    expect(stops.getTime()).toBeLessThanOrEqual(startedAt + hour + 5000);
    expect(
      await checkPasswordLink(database.accounts, {
        secret: secretOf(link),
        now: new Date(),
      }),
    ).toEqual({ ok: true, email: "command-one@example.com" });
  });

  test("the preview falls back to PREVIEW_LINK, and the live copy never uses it", async () => {
    await makeAccount("command-two@example.com");

    const preview = await runCommand(["command-two@example.com"], {
      APP_COPY: "preview",
      APP_ORIGINS: "http://127.0.0.1:4310",
      PREVIEW_LINK: "https://preview-tail.example:10443",
    });
    expect(preview.code).toBe(0);
    expect(linkOf(preview.stdout)).toMatch(/^https:\/\/preview-tail\.example:10443\/new-password#/);
    expect(preview.stdout).not.toContain(localWarning);

    const live = await runCommand(["command-two@example.com"], {
      APP_COPY: "live",
      APP_ORIGINS: "http://127.0.0.1:4310",
      PREVIEW_LINK: "https://preview-tail.example:10443",
    });
    expect(live.code).toBe(0);
    expect(live.stdout).toContain("Copy: live");
    expect(live.stdout).toContain(localWarning);
    expect(linkOf(live.stdout)).toMatch(/^http:\/\/127\.0\.0\.1:4310\/new-password#/);
    expect(live.stdout).not.toContain("preview-tail.example");

    const liveHttps = await runCommand(["command-two@example.com"], {
      APP_COPY: "live",
      APP_ORIGINS: "https://live.example",
      PREVIEW_LINK: "https://preview-tail.example:10443",
    });
    expect(liveHttps.code).toBe(0);
    expect(linkOf(liveHttps.stdout)).toMatch(/^https:\/\/live\.example\/new-password#/);
    expect(liveHttps.stdout).not.toContain("preview-tail.example");
    expect(liveHttps.stdout).not.toContain(localWarning);
  });

  test("with no https address and no private link, the local one is used with its warning", async () => {
    await makeAccount("command-local@example.com");
    const local = await runCommand(["command-local@example.com"], {
      APP_COPY: "preview",
      APP_ORIGINS: "http://127.0.0.1:4310",
      PREVIEW_LINK: "",
    });
    expect(local.code).toBe(0);
    expect(linkOf(local.stdout)).toMatch(/^http:\/\/127\.0\.0\.1:4310\/new-password#/);
    expect(local.stdout).toContain(localWarning);
  });

  test("no email, an unknown email and no database each say one plain sentence and exit 1", async () => {
    const noEmail = await runCommand([]);
    expect(noEmail.code).toBe(1);
    expect(noEmail.stdout).toBe("");
    expect(noEmail.stderr.trim().split("\n")).toHaveLength(1);
    expect(noEmail.stderr).toMatch(/email/i);
    expect(noEmail.stderr).not.toMatch(/\n\s+at /);

    const unknown = await runCommand(["nobody-command@example.com"]);
    expect(unknown.code).toBe(1);
    expect(unknown.stdout).toBe("");
    expect(unknown.stderr.trim().split("\n")).toHaveLength(1);
    expect(unknown.stderr.trim()).toBe("No account has that email.");

    const noDb = await runCommand(["command-one@example.com"], { DB_PORT: "1" });
    expect(noDb.code).toBe(1);
    expect(noDb.stdout).toBe("");
    expect(noDb.stderr.trim().split("\n")).toHaveLength(1);
    expect(noDb.stderr).not.toMatch(/\n\s+at /);
    expect(noDb.stderr).not.toContain("Error:");
  });

  test("a second link ends the first", async () => {
    await makeAccount("command-again@example.com");
    const env = { APP_ORIGINS: "https://again.example" };
    const first = await runCommand(["command-again@example.com"], env);
    const second = await runCommand(["command-again@example.com"], env);
    expect(first.code).toBe(0);
    expect(second.code).toBe(0);
    const firstSecret = secretOf(linkOf(first.stdout));
    const secondSecret = secretOf(linkOf(second.stdout));
    expect(secondSecret).not.toBe(firstSecret);

    const now = new Date();
    expect(await checkPasswordLink(database.accounts, { secret: firstSecret, now })).toEqual({
      ok: false,
      code: "link_ended",
    });
    expect(await checkPasswordLink(database.accounts, { secret: secondSecret, now })).toEqual({
      ok: true,
      email: "command-again@example.com",
    });
  });
});

test("AC-008.7 the link command runs from any folder and skips the preview link for live", async () => {
  await makeAccount("command-live-shell@example.com");
  const result = await run(
    "bash",
    [`${process.cwd()}/scripts/password-link.sh`, "command-live-shell@example.com"],
    baseEnv({
      APP_COPY: "live",
      APP_ORIGINS: "https://live.example:10444",
      PREVIEW_LINK: "https://preview-must-not-be-used.example:10443",
    }),
    "/tmp",
  );
  expect(result.code).toBe(0);
  expect(linkOf(result.stdout)).toMatch(/^https:\/\/live\.example:10444\/new-password#/);
  expect(result.stdout).not.toContain("preview-must-not-be-used.example");
});

describe("AC-007.4 the preview link script", () => {
  test("preview-link show prints the existing link, or exits 1", async () => {
    const none = await fakeTailscale({ Web: {} });
    try {
      const noneRun = await runWithFake(none, ["show", "4310"], baseEnv());
      expect(noneRun.code).toBe(1);
      expect(noneRun.stdout).toBe("");
    } finally {
      await rm(none, { recursive: true, force: true });
    }

    const web = {
      Web: {
        "preview-host.tail.example:10443": {
          Handlers: { "/": { Proxy: "http://127.0.0.1:4310" } },
        },
      },
    };
    const dir = await fakeTailscale(web);
    try {
      const run = await runWithFake(dir, ["show", "4310"], baseEnv());
      expect(run.code).toBe(0);
      expect(run.stdout.trim()).toBe("https://preview-host.tail.example:10443");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("the shell command passes the preview link only as PREVIEW_LINK, never as APP_ORIGINS", async () => {
    await makeAccount("command-script@example.com");
    const web = {
      Web: {
        "preview-host.tail.example:10443": {
          Handlers: { "/": { Proxy: "http://127.0.0.1:4310" } },
        },
      },
    };
    const dir = await fakeTailscale(web);
    try {
      const previewEnv = withFakeBin(
        dir,
        baseEnv({
          APP_COPY: "preview",
          APP_ORIGINS: "http://127.0.0.1:4310",
          PREVIEW_LINK: "",
        }),
      );
      const preview = await runScript(["command-script@example.com"], previewEnv);
      expect(preview.code).toBe(0);
      expect(linkOf(preview.stdout)).toMatch(
        /^https:\/\/preview-host\.tail\.example:10443\/new-password#/,
      );

      // Even if the preview link exists, the live copy must not use it.
      const liveEnv = withFakeBin(
        dir,
        baseEnv({
          APP_COPY: "live",
          APP_ORIGINS: "http://127.0.0.1:4310",
          PREVIEW_LINK: "",
        }),
      );
      const live = await runScript(["command-script@example.com"], liveEnv);
      expect(live.code).toBe(0);
      expect(linkOf(live.stdout)).toMatch(/^http:\/\/127\.0\.0\.1:4310\/new-password#/);
      expect(live.stdout).not.toContain("preview-host.tail.example");
      expect(live.stdout).toContain(localWarning);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

function runWithFake(dir: string, args: string[], env: NodeJS.ProcessEnv) {
  return run("bash", ["scripts/preview-link.sh", ...args], withFakeBin(dir, env));
}
