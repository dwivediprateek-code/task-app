import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { expect, test } from "vitest";

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  if (!address || typeof address === "string") throw new Error("No port");
  return address.port;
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
