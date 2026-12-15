import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { changePassword, type PasswordHasher, passwordHasher } from "../features/accounts/index.ts";
import { requiresSignIn, sessionTokenOf } from "./signed-in.ts";

export type PasswordDeps = {
  database: Database;
  config: Config;
  now: () => Date;
  passwordCost: number;
  hasher?: PasswordHasher;
};

const passwordBody = z.object({ currentPassword: z.string(), newPassword: z.string() });

export function registerPasswordRoutes(server: FastifyInstance, deps: PasswordDeps): void {
  const hasher = deps.hasher ?? passwordHasher;

  server.post("/api/password", { preHandler: requiresSignIn(deps) }, async (request, reply) => {
    const body = passwordBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    const accountId = request.accountId;
    const token = sessionTokenOf(request, deps.config);
    if (!accountId || !token) return reply.code(401).send({ code: "signed_out" });

    const result = await changePassword({
      accounts: deps.database.accounts,
      hasher,
      passwordCost: deps.passwordCost,
      now: deps.now(),
      accountId,
      oldToken: token,
      currentPassword: body.data.currentPassword,
      newPassword: body.data.newPassword,
    });
    if (!result.ok) {
      if (result.code === "paused") {
        return reply.code(429).send({ code: "paused", minutes: result.minutes });
      }
      if (result.code === "signed_out") {
        return reply.code(401).send({ code: "signed_out" });
      }
      if (result.code === "wrong_password") {
        return reply.code(422).send({ code: "invalid", fields: { currentPassword: "wrong" } });
      }
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return reply.code(204).send();
  });
}
