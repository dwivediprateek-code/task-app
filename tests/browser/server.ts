// Started by Playwright: the built app on its own port over HTTPS, with its own throwaway database.
// HTTPS because the sign-in cookie always asks for it, so tests run what we ship (AC-001.10).
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "../../src/server/db/open-database.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase } from "../test-database.ts";

const folder = await mkdtemp(join(tmpdir(), "taskapp-cert-"));
const keyFile = join(folder, "key.pem");
const certFile = join(folder, "cert.pem");
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    keyFile,
    "-out",
    certFile,
    "-days",
    "2",
    "-subj",
    "/CN=127.0.0.1",
    "-addext",
    "subjectAltName=IP:127.0.0.1",
  ],
  { stdio: "ignore" },
);
const https = { key: await readFile(keyFile), cert: await readFile(certFile) };
await rm(folder, { recursive: true, force: true });

// A fixed name, so a run that was cut short is cleaned up by the next one.
const testDatabase = await createTestDatabase("test_browser");
const database = openDatabase(testDatabase.config);
const config = {
  ...testDatabase.config,
  APP_ORIGINS: ["https://127.0.0.1:4330"],
};
const server = await buildServer({ database, config, https });

process.once("SIGTERM", () => {
  void server
    .close()
    .then(() => database.close())
    .then(() => testDatabase.drop());
});

await server.listen({ host: "127.0.0.1", port: 4330 });
