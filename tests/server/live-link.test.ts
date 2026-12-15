import { spawn } from "node:child_process";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";

const liveTarget = "http://127.0.0.1:4320";
const cleanups: string[] = [];

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

type Fake = { dir: string; log: string; status: string };

async function fakeTailscale(web: Record<string, unknown>): Promise<Fake> {
  const dir = await mkdtemp(join(tmpdir(), "taskapp-live-link-"));
  cleanups.push(dir);
  const log = join(dir, "calls");
  const status = join(dir, "status.json");
  await writeFile(log, "");
  await writeFile(status, JSON.stringify({ Web: web }));
  await writeFile(
    join(dir, "tailscale"),
    `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$FAKE_TAILSCALE_LOG"
case "$1 $2" in
  "serve status") cat "$FAKE_TAILSCALE_STATUS" ;;
  "status --json") printf '%s\\n' '{"Self":{"DNSName":"live-host.tail.example."}}' ;;
  *) exit 0 ;;
esac
`,
  );
  await chmod(join(dir, "tailscale"), 0o755);
  return { dir, log, status };
}

function envFor(fake: Fake): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: `${fake.dir}:${process.env["PATH"] ?? ""}`,
    FAKE_TAILSCALE_LOG: fake.log,
    FAKE_TAILSCALE_STATUS: fake.status,
  };
}

function run(
  args: string[],
  fake: Fake,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", ["scripts/live-link.sh", ...args], {
      cwd: process.cwd(),
      env: envFor(fake),
      stdio: ["ignore", "pipe", "pipe"],
    });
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

test("AC-008.1 the live link is fixed to port 10444 and the app on 4320", async () => {
  const fake = await fakeTailscale({});
  const made = await run(["on"], fake);
  expect(made.code).toBe(0);
  expect(made.stdout.trim()).toBe("https://live-host.tail.example:10444");
  expect(await read(fake.log)).toContain(`serve --bg --https=10444 ${liveTarget}`);
});

test("AC-008.1 an occupied live port is refused and other links are left alone", async () => {
  const fake = await fakeTailscale({
    "live-host.tail.example:10444": {
      Handlers: { "/": { Proxy: "http://127.0.0.1:9999" } },
    },
    "other-host.tail.example:443": {
      Handlers: { "/": { Proxy: "http://127.0.0.1:5984" } },
    },
  });
  const refused = await run(["on"], fake);
  expect(refused.code).toBe(1);
  expect(refused.stderr).toMatch(/10444/);
  expect(await read(fake.log)).not.toContain("serve --bg");

  const no = await run(["show"], fake);
  expect(no.code).toBe(1);
  expect(no.stdout).toBe("");
});

test("AC-008.1 off removes only the live mapping", async () => {
  const fake = await fakeTailscale({
    "live-host.tail.example:10444": {
      Handlers: { "/": { Proxy: liveTarget } },
    },
  });
  const shown = await run(["show"], fake);
  expect(shown.code).toBe(0);
  expect(shown.stdout.trim()).toBe("https://live-host.tail.example:10444");

  const off = await run(["off"], fake);
  expect(off.code).toBe(0);
  expect(await read(fake.log)).toContain("serve --https=10444 off");

  const missing = await fakeTailscale({});
  const nothing = await run(["off"], missing);
  expect(nothing.code).toBe(1);
  expect(await read(missing.log)).not.toContain("off");
});

async function read(path: string): Promise<string> {
  return (await import("node:fs/promises")).readFile(path, "utf8");
}
