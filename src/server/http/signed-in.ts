import type { FastifyReply, FastifyRequest } from "fastify";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { readSession, sessionCookieSeconds } from "../features/accounts/index.ts";

/**
 * AC-001.10 and specs/architecture.md: the cookie always needs HTTPS and is unique to this copy.
 * `__Host-` also means no Domain, Path=/ and Secure.
 */
export function sessionCookieName(config: Config): string {
  return `__Host-taskapp-${config.APP_COPY}`;
}

const cookieOptions = { path: "/", secure: true, httpOnly: true, sameSite: "strict" } as const;

export function setSessionCookie(reply: FastifyReply, config: Config, token: string): void {
  reply.setCookie(sessionCookieName(config), token, {
    ...cookieOptions,
    maxAge: sessionCookieSeconds,
  });
}

export function clearSessionCookie(reply: FastifyReply, config: Config): void {
  reply.clearCookie(sessionCookieName(config), cookieOptions);
}

export function sessionTokenOf(request: FastifyRequest, config: Config): string | undefined {
  return request.cookies[sessionCookieName(config)];
}

type GuardDeps = { database: Database; config: Config; now: () => Date };

declare module "fastify" {
  interface FastifyRequest {
    /** Set by `requiresSignIn` on guarded routes. */
    accountId: string | null;
  }
}

/**
 * The order is AC-001.12's: no valid session first, then a page opened for another account.
 * Tabs share one cookie, so the page's own account header decides (AC-001.12).
 */
export function requiresSignIn({ database, config, now }: GuardDeps) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const token = sessionTokenOf(request, config);
    const session = token ? await readSession(database.accounts, { token, now: now() }) : null;
    if (!token || !session) {
      reply.code(401).send({ code: "signed_out" });
      return;
    }

    const forAccount = request.headers["taskapp-account"];
    if (typeof forAccount !== "string" || forAccount !== session.accountId) {
      reply.code(409).send({ code: "other_account" });
      return;
    }

    if (session.renewed) setSessionCookie(reply, config, token);
    request.accountId = session.accountId;
  };
}
