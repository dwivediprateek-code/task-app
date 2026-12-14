import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { isId } from "../../shared/ids.ts";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { accountTimeZone } from "../features/accounts/index.ts";
import {
  answerResetItem,
  clearStep,
  dismissResetLine,
  endWithoutCounting,
  redoSkipped,
  resetSummary,
  resetView,
  startResetHere,
} from "../features/reset-steps/index.ts";
import { requiresSignIn } from "./signed-in.ts";
import { startsToday } from "./today.ts";

export type ResetDeps = { database: Database; config: Config; now: () => Date };

const startBody = z.object({ id: z.string() });

const stepBody = z.object({ result: z.enum(["clear", "skipped"]) });

const answerBody = z.object({ step: z.number().int(), itemId: z.string() });

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

function resetIdOf(request: FastifyRequest): string | null {
  const id = (request.params as { id?: string }).id ?? "";
  return isId(id) ? id : null;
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

  // AC-006.9 and AC-006.10: the line Ready shows and the measure Settings shows. Reading it
  // never starts or moves a reset.
  server.get("/api/resets/summary", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    return resetSummary(
      deps.database.withAccount,
      deps.database.accounts,
      accountId,
      request.today,
      deps.now(),
    );
  });

  // AC-006.9: dismissing hides the line on every device until the next reset day.
  server.post("/api/resets/dismiss", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    await dismissResetLine(deps.database.withAccount, accountId, request.today);
    return resetSummary(
      deps.database.withAccount,
      deps.database.accounts,
      accountId,
      request.today,
      deps.now(),
    );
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

      const id = resetIdOf(request);
      if (!id) return reply.code(404).send({ code: "not_found" });
      const step = Number((request.params as { step?: string }).step);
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

  // AC-006.6 and AC-006.7: the two answers that change nothing else.
  server.post("/api/resets/:id/answers", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = resetIdOf(request);
    if (!id) return reply.code(404).send({ code: "not_found" });
    const body = answerBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });

    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    const outcome = await answerResetItem(
      deps.database.withAccount,
      accountId,
      { id, step: body.data.step, itemId: body.data.itemId },
      { today: request.today, timeZone },
      deps.now(),
    );
    if (!outcome.ok) {
      if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
      if (outcome.code === "invalid") return reply.code(422).send({ code: "invalid", fields: {} });
      return reply.code(409).send({ code: outcome.code });
    }
    return outcome.view;
  });

  // AC-006.8: doing the skipped steps again.
  server.post("/api/resets/:id/redo", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = resetIdOf(request);
    if (!id) return reply.code(404).send({ code: "not_found" });
    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    const outcome = await redoSkipped(
      deps.database.withAccount,
      accountId,
      { id },
      { today: request.today, timeZone },
      deps.now(),
    );
    if (!outcome.ok) {
      if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
      return reply.code(409).send({ code: outcome.code });
    }
    return outcome.view;
  });

  // AC-006.8: ending without counting, only when no step is left to do.
  server.post("/api/resets/:id/end", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = resetIdOf(request);
    if (!id) return reply.code(404).send({ code: "not_found" });
    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    const outcome = await endWithoutCounting(
      deps.database.withAccount,
      accountId,
      { id },
      { today: request.today, timeZone },
      deps.now(),
    );
    if (!outcome.ok) {
      if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
      return reply.code(409).send({ code: outcome.code });
    }
    return outcome.view;
  });
}
