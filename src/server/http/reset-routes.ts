import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { isId } from "../../shared/ids.ts";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { accountTimeZone } from "../features/accounts/index.ts";
import { clearStep, resetView, startResetHere } from "../features/reset-steps/index.ts";
import { requiresSignIn } from "./signed-in.ts";
import { startsToday } from "./today.ts";

export type ResetDeps = { database: Database; config: Config; now: () => Date };

const startBody = z.object({ id: z.string() });

const stepBody = z.object({ result: z.enum(["clear", "skipped"]) });

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

export function registerResetRoutes(server: FastifyInstance, deps: ResetDeps): void {
  const guard = requiresSignIn(deps);
  const today = startsToday(deps);

  // AC-006.1 and AC-006.2: reading the screen never starts, moves or finishes a reset.
  server.get("/api/resets", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    return resetView(deps.database.withAccount, accountId, request.today, timeZone, deps.now());
  });

  // AC-006.1: the device makes the ID. A second press answers with the one under way.
  server.post("/api/resets", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const body = startBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isId(body.data.id)) {
      return reply.code(422).send({ code: "invalid", fields: { id: "invalid" } });
    }

    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    const outcome = await startResetHere(
      deps.database.withAccount,
      accountId,
      { id: body.data.id, today: request.today, timeZone },
      deps.now(),
    );
    return reply.code(outcome.created ? 201 : 200).send(outcome.view);
  });

  // AC-006.2: a clear or a skip, safe to send twice.
  server.post(
    "/api/resets/:id/steps/:step",
    { preHandler: [guard, today] },
    async (request, reply) => {
      const accountId = accountOf(request);
      if (!accountId) return reply.code(401).send({ code: "signed_out" });

      const params = request.params as { id?: string; step?: string };
      const id = params.id ?? "";
      if (!isId(id)) return reply.code(404).send({ code: "not_found" });
      const step = Number(params.step);
      if (!Number.isInteger(step) || step < 1 || step > 5) {
        return reply.code(422).send({ code: "invalid", fields: { step: "invalid" } });
      }

      const body = stepBody.safeParse(request.body);
      if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });

      const timeZone = await accountTimeZone(deps.database.accounts, accountId);
      const outcome = await clearStep(
        deps.database.withAccount,
        accountId,
        { id, step, result: body.data.result },
        { today: request.today, timeZone },
        deps.now(),
      );
      if (!outcome.ok) {
        if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
        if (outcome.code === "invalid")
          return reply.code(422).send({ code: "invalid", fields: {} });
        return reply.code(409).send({ code: outcome.code });
      }
      return { view: outcome.view, movedOn: outcome.movedOn };
    },
  );
}
