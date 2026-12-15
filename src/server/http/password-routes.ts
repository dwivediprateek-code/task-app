import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import {
  changePassword,
  checkPasswordLink,
  type PasswordHasher,
  passwordHasher,
  usePasswordLink,
} from "../features/accounts/index.ts";
import { requiresSignIn, sessionTokenOf, setSessionCookie } from "./signed-in.ts";

export type PasswordDeps = {
  database: Database;
  config: Config;
  now: () => Date;
  passwordCost: number;
  hasher?: PasswordHasher;
};

const passwordBody = z.object({ currentPassword: z.string(), newPassword: z.string() });
const checkLinkBody = z.object({ secret: z.string().max(200) });
const linkUseBody = z.object({ secret: z.string().max(200), newPassword: z.string() });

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

  // The secret only ever travels in a body, never in an address (AC-007.4, AC-007.5).
  server.post("/api/password-links/check", async (request, reply) => {
    const body = checkLinkBody.safeParse(request.body);
    if (!body.success) return reply.code(410).send({ code: "link_ended" });

    const checked = await checkPasswordLink(deps.database.accounts, {
      secret: body.data.secret,
      now: deps.now(),
    });
    if (!checked.ok) return reply.code(410).send({ code: "link_ended" });
    return { email: checked.email };
  });

  server.post("/api/password-links/use", async (request, reply) => {
    const body = linkUseBody.safeParse(request.body);
    if (!body.success) return reply.code(410).send({ code: "link_ended" });

    const oldToken = sessionTokenOf(request, deps.config);
    // biome-ignore lint/correctness/useHookAtTopLevel: usePasswordLink is a server action, not a React hook.
    const result = await usePasswordLink({
      accounts: deps.database.accounts,
      hasher,
      passwordCost: deps.passwordCost,
      now: deps.now(),
      secret: body.data.secret,
      newPassword: body.data.newPassword,
      ...(oldToken ? { oldToken } : {}),
    });
    if (!result.ok) {
      if (result.code === "link_ended") {
        return reply.code(410).send({ code: "link_ended" });
      }
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    setSessionCookie(reply, deps.config, result.token);
    return { account: result.account };
  });
}
