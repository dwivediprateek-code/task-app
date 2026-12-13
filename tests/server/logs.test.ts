import { Writable } from "node:stream";
import { expect, test } from "vitest";
import { buildServer } from "../../src/server/http/build-server.ts";

const privateEmail = "secret.person@example.com";
const privatePassword = "hunter2-is-not-real";
const privateWords = "buy a surprise present";
const privateCookie = "a-cookie-value-nobody-may-see";

class Collector extends Writable {
  lines: string[] = [];
  override _write(chunk: Buffer, _encoding: BufferEncoding, done: (error?: Error | null) => void) {
    this.lines.push(chunk.toString());
    done();
  }
}

function expectNothingPrivate(log: string): void {
  for (const secret of [privateEmail, privatePassword, privateWords, privateCookie]) {
    expect(log).not.toContain(secret);
  }
}

test("logs hold no words, emails, passwords or cookies, and never a database detail", async () => {
  const log = new Collector();
  const server = await buildServer({
    databaseIsUp: async () => true,
    log: true,
    logStream: log,
  });

  // A wrong body: the body parser names the field, never the values.
  server.post(
    "/api/probe",
    {
      schema: {
        body: {
          type: "object",
          required: ["email"],
          properties: { email: { type: "string" } },
        },
      },
    },
    async () => ({ ok: true }),
  );

  // A database failure whose detail would usually name the email that was taken.
  server.post("/api/explode", async () => {
    throw Object.assign(new Error(`duplicate key: ${privateEmail}`), {
      name: "error",
      code: "23505",
      constraint: "accounts_email_key",
      detail: `Key (email_key)=(${privateEmail}) already exists.`,
    });
  });

  const wrongBody = await server.inject({
    method: "POST",
    url: "/api/probe",
    headers: { cookie: `__Host-taskapp-preview=${privateCookie}` },
    payload: { password: privatePassword, words: privateWords },
  });
  expect(wrongBody.statusCode).toBe(400);
  expect(wrongBody.body).not.toContain(privateEmail);

  const failure = await server.inject({ method: "POST", url: "/api/explode" });
  expect(failure.statusCode).toBe(500);
  expect(failure.json()).toEqual({ code: "server_error" });

  const written = log.lines.join("");
  expectNothingPrivate(written);
  // Enough to follow what happened, and nothing more.
  expect(written).toContain('"route":"/api/probe"');
  expect(written).toContain('"status":400');
  expect(written).toContain('"route":"/api/explode"');
  expect(written).toContain('"code":"23505"');
  expect(written).toContain('"constraint":"accounts_email_key"');

  await server.close();
});
