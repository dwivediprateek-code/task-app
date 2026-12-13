import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { getProject, listProjects } from "../features/project-changes/index.ts";
import { createProject, editProject, isProjectId } from "../features/projects/index.ts";
import { isChangeId } from "../features/tasks/index.ts";
import { requiresSignIn } from "./signed-in.ts";

export type ProjectDeps = { database: Database; config: Config; now: () => Date };

const createBody = z.object({
  id: z.string(),
  changeId: z.string(),
  name: z.string(),
  doneWhen: z.string().optional(),
});

const editBody = z.object({
  changeId: z.string(),
  name: z.string().optional(),
  doneWhen: z.string().optional(),
});

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

export function registerProjectRoutes(server: FastifyInstance, deps: ProjectDeps): void {
  const guard = requiresSignIn(deps);

  // AC-004.1 and AC-004.5: the active projects, stuck ones first.
  server.get("/api/projects", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    return listProjects(deps.database.withAccount, accountId);
  });

  // AC-004.3: one project with its own tasks.
  server.get("/api/projects/:id", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isProjectId(id)) return reply.code(404).send({ code: "not_found" });
    const project = await getProject(deps.database.withAccount, accountId, id);
    if (!project) return reply.code(404).send({ code: "not_found" });
    return project;
  });

  // AC-004.1: the device makes the ID, so a retry after a lost answer never makes a second project.
  server.post("/api/projects", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const body = createBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    const fields: Record<string, string> = {};
    if (!isProjectId(body.data.id)) fields["id"] = "invalid";
    if (!isChangeId(body.data.changeId)) fields["changeId"] = "invalid";
    if (Object.keys(fields).length > 0) return reply.code(422).send({ code: "invalid", fields });

    const result = await createProject(
      deps.database.withAccount,
      accountId,
      {
        id: body.data.id,
        changeId: body.data.changeId,
        name: body.data.name,
        ...(body.data.doneWhen === undefined ? {} : { doneWhen: body.data.doneWhen }),
      },
      deps.now(),
    );
    if (!result.ok) {
      if (result.code === "changed") return reply.code(409).send({ code: "changed" });
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return reply.code(result.created ? 201 : 200).send(result.project);
  });

  // AC-004.1 and AC-004.12: only the fields someone changed, so two devices keep both changes.
  server.patch("/api/projects/:id", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isProjectId(id)) return reply.code(404).send({ code: "not_found" });

    const body = editBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isChangeId(body.data.changeId)) {
      return reply.code(422).send({ code: "invalid", fields: { changeId: "invalid" } });
    }

    const result = await editProject(
      deps.database.withAccount,
      accountId,
      {
        id,
        changeId: body.data.changeId,
        ...(body.data.name === undefined ? {} : { name: body.data.name }),
        ...(body.data.doneWhen === undefined ? {} : { doneWhen: body.data.doneWhen }),
      },
      deps.now(),
    );
    if (!result.ok) {
      if (result.code === "not_found") return reply.code(404).send({ code: "not_found" });
      if (result.code === "changed") return reply.code(409).send({ code: "changed" });
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return result.project;
  });
}
