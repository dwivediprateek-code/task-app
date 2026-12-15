import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import {
  endSession,
  type PasswordHasher,
  passwordHasher,
  readSession,
  signIn,
  signUp,
} from "../features/accounts/index.ts";
import {
  clearSessionCookie,
  requiresSignIn,
  sessionTokenOf,
  setSessionCookie,
} from "./signed-in.ts";

export type SessionDeps = {
  database: Database;
  config: Config;
  now: () => Date;
  passwordCost: number;
  unknownEmailHash: string;
  hasher?: PasswordHasher;
};

const signUpBody = z.object({
  email: z.string(),
  password: z.string(),
  timeZone: z.unknown().optional(),
});
const signInBody = z.object({ email: z.string(), password: z.string() });

export function registerSessionRoutes(server: FastifyInstance, deps: SessionDeps): void {
  const hasher = deps.hasher ?? passwordHasher;

  // Who this page is for. The browser asks before showing anything (AC-001.12).
  server.get("/api/session", async (request, reply) => {
    const token = sessionTokenOf(request, deps.config);
    if (!token) return { account: null };

    const session = await readSession(deps.database.accounts, { token, now: deps.now() });
    // AC-007.5: a check that finds no session never clears the cookie. Another tab may have just
    // signed this browser in; only signing out clears the cookie.
    if (!session) return { account: null };
    if (session.renewed) setSessionCookie(reply, deps.config, token);

    const account = await deps.database.accounts
      .selectFrom("accounts")
      .select(["id", "email"])
      .where("id", "=", session.accountId)
      .executeTakeFirst();
    // The session outlived its account; it does nothing and the next sign-in replaces it.
    if (!account) return { account: null };
    return { account };
  });

  server.post("/api/accounts", async (request, reply) => {
    const body = signUpBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    const oldToken = sessionTokenOf(request, deps.config);

    const result = await signUp({
      accounts: deps.database.accounts,
      hasher,
      passwordCost: deps.passwordCost,
      now: deps.now(),
      email: body.data.email,
      password: body.data.password,
      timeZone: body.data.timeZone,
      ...(oldToken ? { oldToken } : {}),
    });
    if (!result.ok) {
      if (result.code === "email_used") return reply.code(409).send({ code: "email_used" });
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }

    setSessionCookie(reply, deps.config, result.token);
    return reply.code(201).send({ account: result.account });
  });

  server.post("/api/session", async (request, reply) => {
    const body = signInBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    const oldToken = sessionTokenOf(request, deps.config);

    const result = await signIn({
      accounts: deps.database.accounts,
      hasher,
      now: deps.now(),
      email: body.data.email,
      password: body.data.password,
      unknownEmailHash: deps.unknownEmailHash,
      ...(oldToken ? { oldToken } : {}),
    });
    if (!result.ok) {
      if (result.code === "paused") {
        return reply.code(429).send({ code: "paused", minutes: result.minutes });
      }
      return reply.code(401).send({ code: "wrong_details" });
    }

    setSessionCookie(reply, deps.config, result.token);
    return { account: result.account };
  });

  // AC-001.2: ends this browser's session on the server; other devices stay signed in.
  server.delete("/api/session", { preHandler: requiresSignIn(deps) }, async (request, reply) => {
    const token = sessionTokenOf(request, deps.config);
    if (token) await endSession(deps.database.accounts, token);
    clearSessionCookie(reply, deps.config);
    return reply.code(204).send();
  });
}
