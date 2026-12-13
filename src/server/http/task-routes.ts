import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { catchThought, getTask, isTaskId, listUnsorted } from "../features/tasks/index.ts";
import { requiresSignIn } from "./signed-in.ts";

export type TaskDeps = { database: Database; config: Config; now: () => Date };

const catchBody = z.object({
  id: z.string(),
  words: z.string(),
  note: z.string().optional(),
});

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

export function registerTaskRoutes(server: FastifyInstance, deps: TaskDeps): void {
  const guard = requiresSignIn(deps);

  // AC-001.5: the list says only which thoughts have a note; the note loads when opened.
  server.get("/api/tasks", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const state = (request.query as Record<string, unknown> | undefined)?.["state"];
    if (state !== "unsorted") return reply.code(422).send({ code: "invalid", fields: {} });

    return listUnsorted(deps.database.withAccount, accountId);
  });

  server.get("/api/tasks/:id", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    const task = await getTask(deps.database.withAccount, accountId, id);
    if (!task) return reply.code(404).send({ code: "not_found" });
    return task;
  });

  server.post("/api/tasks", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const body = catchBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isTaskId(body.data.id)) {
      return reply.code(422).send({ code: "invalid", fields: { id: "invalid" } });
    }

    const result = await catchThought(
      deps.database.withAccount,
      accountId,
      { id: body.data.id, words: body.data.words, note: body.data.note ?? "" },
      deps.now(),
    );
    if (!result.ok) {
      if (result.code === "not_found") return reply.code(404).send({ code: "not_found" });
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }

    return reply.code(result.created ? 201 : 200).send(result.task);
  });
}
