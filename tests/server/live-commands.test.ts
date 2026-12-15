import { spawn } from "node:child_process";
import { chmod, copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

type Fake = {
  root: string;
  bin: string;
  log: string;
  port: number;
  server: Server;
};

async function fakeLive(): Promise<Fake> {
  const root = await mkdtemp(join(tmpdir(), "taskapp-live-command-"));
  const bin = await mkdtemp(join(tmpdir(), "taskapp-live-bin-"));
  const log = join(bin, "calls");
  await writeFile(log, "");
  await writeFile(
    join(bin, "docker"),
    `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >> "$FAKE_LOG"
exit 0
`,
  );
  await writeFile(
    join(bin, "systemctl"),
    `#!/usr/bin/env bash
printf 'systemctl %s\\n' "$*" >> "$FAKE_LOG"
exit 0
`,
  );
  await writeFile(
    join(bin, "journalctl"),
    `#!/usr/bin/env bash
printf 'journalctl %s\\n' "$*" >> "$FAKE_LOG"
printf '%s\\n' 'line one' 'line two'
`,
  );
  for (const name of ["docker", "systemctl", "journalctl"]) {
    await chmod(join(bin, name), 0o755);
  }

  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ database: "connected" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  const port = address.port;
  await writeFile(
    join(root, "runtime.env"),
    [
      "APP_COPY=live",
      `APP_PORT=${port}`,
      "APP_ORIGINS=https://live.example:10444",
      "DB_HOST=127.0.0.1",
      "DB_PORT=5545",
      "DB_NAME=taskapp_live",
      "DB_ACCOUNTS_PASSWORD=test",
      "DB_PRODUCT_PASSWORD=test",
      "",
    ].join("\n"),
  );

  cleanups.push(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
    await rm(bin, { recursive: true, force: true });
  });
  return { root, bin, log, port, server };
}

function run(
  live: Fake,
  args: string[],
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", ["scripts/live.sh", ...args], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        LIVE_ROOT: live.root,
        PATH: `${live.bin}:${process.env["PATH"] ?? ""}`,
        FAKE_LOG: live.log,
      },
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

test("AC-008.6 start, stop and logs are one command each and repeated calls are safe", async () => {
  const live = await fakeLive();
  const started = await run(live, ["start"]);
  expect(started.code, started.stderr).toBe(0);
  expect(started.stdout).toMatch(/answering/);
  const first = await readFile(live.log, "utf8");
  expect(first).toContain("systemctl --user start taskapp-live");

  const again = await run(live, ["start"]);
  expect(again.code, again.stderr).toBe(0);
  const second = await readFile(live.log, "utf8");
  expect(second.split("systemctl --user start taskapp-live").length - 1).toBe(2);

  const stopped = await run(live, ["stop"]);
  expect(stopped.code, stopped.stderr).toBe(0);
  expect(stopped.stdout).toMatch(/stopped/);
  expect(await readFile(live.log, "utf8")).toContain("systemctl --user stop taskapp-live");

  const stoppedAgain = await run(live, ["stop"]);
  expect(stoppedAgain.code, stoppedAgain.stderr).toBe(0);

  const logs = await run(live, ["logs"]);
  expect(logs.code, logs.stderr).toBe(0);
  expect(logs.stdout).toContain("line one");
  expect(logs.stdout).toContain("line two");
  expect(await readFile(live.log, "utf8")).toContain("journalctl --user -u taskapp-live");
});

test("AC-008.6 a missing settings file is one plain sentence", async () => {
  const root = await mkdtemp(join(tmpdir(), "taskapp-live-missing-"));
  cleanups.push(async () => rm(root, { recursive: true, force: true }));
  const result = await run(
    { root, bin: root, log: join(root, "calls"), port: 1, server: createServer() },
    ["start"],
  );
  expect(result.code).toBe(1);
  expect(result.stderr.trim()).toMatch(/settings/i);
  expect(result.stderr.trim().split("\n")).toHaveLength(1);
});

test("AC-008.5 the installed livectl uses its own folder and refuses update before install", async () => {
  const live = await fakeLive();
  await copyFile("scripts/live.sh", join(live.root, "livectl"));
  await chmod(join(live.root, "livectl"), 0o700);
  const { LIVE_ROOT: _root, ...baseEnv } = process.env;
  const installed = (args: string[]) =>
    new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
      const child = spawn(join(live.root, "livectl"), args, {
        cwd: tmpdir(),
        env: {
          ...baseEnv,
          PATH: `${live.bin}:${process.env["PATH"] ?? ""}`,
          FAKE_LOG: live.log,
        },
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

  const update = await installed(["update"]);
  expect(update.code).toBe(1);
  expect(update.stderr.trim()).toBe("live: the live app is not installed");

  const started = await installed(["start"]);
  expect(started.code, started.stderr).toBe(0);
  expect(started.stdout).toContain("live: answering at https://live.example:10444");
  expect(await readFile(live.log, "utf8")).toContain("systemctl --user start taskapp-live");
});
