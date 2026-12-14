import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import {
  getProject,
  listProjects,
  moveProject,
  restoreProject,
} from "../features/project-changes/index.ts";
import { createProject, editProject, isProjectId } from "../features/projects/index.ts";
import { addStep, isChangeId } from "../features/tasks/index.ts";
import { requiresSignIn } from "./signed-in.ts";
import { startsToday } from "./today.ts";

export type ProjectDeps = { database: Database; config: Config; now: () => Date };

const createBody = z.object({
  id: z.string(),
  changeId: z.string(),
  name: z.string(),
  doneWhen: z.string().optional(),
});

const changeBody = z.object({ changeId: z.string() });

const moveBody = z.object({
  changeId: z.string(),
  from: z.enum(["active", "later", "finished", "trashed"]),
  to: z.enum(["active", "later", "finished", "trashed"]),
  tasks: z.enum(["finish", "keep", "delete"]).optional(),
});

const stepBody = z.object({
  id: z.string(),
  changeId: z.string(),
  words: z.string(),
  placeId: z.string().optional(),
  withWhom: z.string().optional(),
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
  const today = startsToday(deps);

  // AC-004.1 and AC-004.5: the active projects, stuck ones first.
  server.get("/api/projects", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    return listProjects(deps.database.withAccount, accountId, request.today);
  });

  // AC-004.3: one project with its own tasks.
  server.get("/api/projects/:id", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isProjectId(id)) return reply.code(404).send({ code: "not_found" });
    const project = await getProject(deps.database.withAccount, accountId, id, request.today);
    if (!project) return reply.code(404).send({ code: "not_found" });
    return project;
  });

  // AC-004.1: the device makes the ID, so a retry after a lost answer never makes a second project.
  server.post("/api/projects", { preHandler: [guard, today] }, async (request, reply) => {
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

  // AC-004.9: moving a project to Later and back changes only the project.
  server.post("/api/projects/:id/move", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isProjectId(id)) return reply.code(404).send({ code: "not_found" });

    const body = moveBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isChangeId(body.data.changeId)) {
      return reply.code(422).send({ code: "invalid", fields: { changeId: "invalid" } });
    }

    const result = await moveProject(
      deps.database.withAccount,
      accountId,
      {
        id,
        changeId: body.data.changeId,
        from: body.data.from,
        to: body.data.to,
        ...(body.data.tasks === undefined ? {} : { tasks: body.data.tasks }),
        today: request.today,
      },
      deps.now(),
    );
    if (!result.ok) {
      if (result.code === "not_found") return reply.code(404).send({ code: "not_found" });
      if (result.code === "changed") return reply.code(409).send({ code: "changed" });
      if (result.code === "choose") {
        return reply.code(409).send({ code: "choose", counts: result.counts });
      }
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return { ...result.project, returned: result.returned };
  });

  // AC-004.10: a project in Trash comes back with the tasks deleted along with it.
  server.post(
    "/api/projects/:id/restore",
    { preHandler: [guard, today] },
    async (request, reply) => {
      const accountId = accountOf(request);
      if (!accountId) return reply.code(401).send({ code: "signed_out" });

      const id = (request.params as { id?: string }).id ?? "";
      if (!isProjectId(id)) return reply.code(404).send({ code: "not_found" });

      const body = changeBody.safeParse(request.body);
      if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
      if (!isChangeId(body.data.changeId)) {
        return reply.code(422).send({ code: "invalid", fields: { changeId: "invalid" } });
      }

      const result = await restoreProject(
        deps.database.withAccount,
        accountId,
        { id, changeId: body.data.changeId },
        deps.now(),
        request.today,
      );
      if (!result.ok) {
        if (result.code === "not_found") return reply.code(404).send({ code: "not_found" });
        return reply.code(409).send({ code: "changed" });
      }
      return {
        project: result.project,
        placesReplaced: result.placesReplaced,
        returned: result.returned,
      };
    },
  );

  // AC-004.2: a step becomes a Ready task in the project, all or nothing.
  server.post("/api/projects/:id/steps", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isProjectId(id)) return reply.code(404).send({ code: "not_found" });

    const body = stepBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    const fields: Record<string, string> = {};
    if (!isProjectId(body.data.id)) fields["id"] = "invalid";
    if (!isChangeId(body.data.changeId)) fields["changeId"] = "invalid";
    if (Object.keys(fields).length > 0) return reply.code(422).send({ code: "invalid", fields });

    const result = await addStep(
      deps.database.withAccount,
      accountId,
      {
        projectId: id,
        id: body.data.id,
        changeId: body.data.changeId,
        words: body.data.words,
        ...(body.data.placeId === undefined ? {} : { placeId: body.data.placeId }),
        ...(body.data.withWhom === undefined ? {} : { withWhom: body.data.withWhom }),
        today: request.today,
      },
      deps.now(),
    );
    if (!result.ok) {
      if (result.code === "not_found" || result.code === "place_not_found") {
        return reply.code(404).send({ code: result.code });
      }
      if (result.code === "project_not_active" || result.code === "changed") {
        return reply.code(409).send({ code: result.code });
      }
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return reply.code(result.created ? 201 : 200).send(result.task);
  });

  // AC-004.1 and AC-004.12: only the fields someone changed, so two devices keep both changes.
  server.patch("/api/projects/:id", { preHandler: [guard, today] }, async (request, reply) => {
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
