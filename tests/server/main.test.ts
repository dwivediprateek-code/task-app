import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  if (!address || typeof address === "string") throw new Error("No port");
  return address.port;
}

async function startMain(env: NodeJS.ProcessEnv, cwd = process.cwd()) {
  const child = spawn(
    join(process.cwd(), "node_modules/.bin/tsx"),
    [join(process.cwd(), "src/server/main.ts")],
    {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk: Buffer) => {
    stdout += chunk.toString();
  });
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  const timer = setTimeout(() => child.kill("SIGKILL"), 15_000);
  const [code] = (await once(child, "exit")) as [number | null, NodeJS.Signals | null];
  clearTimeout(timer);
  return { code, stdout, stderr };
}

test("N-003 the real server answers on 127.0.0.1 and on no other address", async () => {
  const port = await freePort();
  const server = spawn("node_modules/.bin/tsx", ["src/server/main.ts"], {
    env: { ...process.env, APP_PORT: String(port) },
    stdio: "ignore",
  });
  try {
    const health = (host: string) =>
      fetch(`http://${host}:${port}/api/health`, { signal: AbortSignal.timeout(1000) });
    await expect
      .poll(
        () =>
          health("127.0.0.1").then(
            (r) => r.status,
            () => 0,
          ),
        { timeout: 10_000 },
      )
      .toBe(200);

    const others = Object.values(networkInterfaces())
      .flatMap((addresses) => addresses ?? [])
      .filter(({ family, internal }) => family === "IPv4" && !internal);
    for (const { address } of others) {
      await expect(health(address)).rejects.toThrow();
    }
  } finally {
    server.kill();
    await once(server, "exit");
  }
});

test("AC-008.5 missing or wrong settings stop the app with one plain sentence", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "taskapp-settings-"));
  const clean = {
    PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
    HOME: cwd,
    TMPDIR: tmpdir(),
  };
  try {
    const missing = await startMain(clean, cwd);
    expect(missing.code).toBe(1);
    expect(missing.stderr.trim()).toBe(
      "Missing or wrong settings: APP_COPY, APP_PORT, APP_ORIGINS, DB_HOST, DB_PORT, DB_NAME, DB_ACCOUNTS_PASSWORD, DB_PRODUCT_PASSWORD. See .env.example",
    );
    expect(missing.stderr).not.toContain("    at ");

    const wrong = await startMain(
      {
        ...clean,
        APP_COPY: "staging",
        APP_PORT: "4310",
        APP_ORIGINS: "http://127.0.0.1:4310",
        DB_HOST: "127.0.0.1",
        DB_PORT: "5544",
        DB_NAME: "taskapp_preview",
        DB_ACCOUNTS_PASSWORD: "test",
        DB_PRODUCT_PASSWORD: "test",
      },
      cwd,
    );
    expect(wrong.code).toBe(1);
    expect(wrong.stderr.trim()).toBe("Missing or wrong settings: APP_COPY. See .env.example");
    expect(wrong.stderr).not.toContain("    at ");
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 30_000);

test("AC-008.5 a taken port stops the app and says so", async () => {
  const port = await freePort();
  const blocker = createServer().listen(port, "127.0.0.1");
  await once(blocker, "listening");
  try {
    const result = await startMain({ ...process.env, APP_PORT: String(port) });
    expect(result.code).toBe(1);
    expect(result.stderr.trim()).toBe(
      `Port ${port} is already in use on 127.0.0.1; stop whatever uses it and try again.`,
    );
    expect(result.stderr).not.toContain("    at ");
  } finally {
    blocker.close();
  }
}, 30_000);
