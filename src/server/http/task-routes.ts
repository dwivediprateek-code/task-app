import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { localDay } from "../../shared/day.ts";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { accountTimeZone } from "../features/accounts/index.ts";
import {
  catchThought,
  countStates,
  editTask,
  finishTask,
  getTask,
  isChangeId,
  isTaskId,
  listComingBack,
  listReady,
  listState,
  listUnsorted,
  moveTask,
  restoreTask,
  sortTask,
  undoCard,
  undoFinish,
} from "../features/tasks/index.ts";
import { requiresSignIn } from "./signed-in.ts";
import { startsToday } from "./today.ts";

export type TaskDeps = { database: Database; config: Config; now: () => Date };

const catchBody = z.object({
  id: z.string(),
  words: z.string(),
  note: z.string().optional(),
});

const cardProjectBody = z.object({
  id: z.string(),
  name: z.string().optional(),
});

const sortBody = z.object({
  changeId: z.string(),
  words: z.string(),
  placeId: z.string().optional(),
  withWhom: z.string().optional(),
  project: cardProjectBody.optional(),
  dueOn: z.string().nullable().optional(),
  bringBackOn: z.string().nullable().optional(),
});

const moveBody = z.object({
  changeId: z.string(),
  to: z.enum(["ready", "with_others", "later", "done", "trashed"]),
  openedAs: z.enum(["unsorted", "ready", "with_others", "later", "done", "trashed"]).optional(),
  words: z.string().optional(),
  placeId: z.string().optional(),
  withWhom: z.string().optional(),
  project: cardProjectBody.optional(),
  dueOn: z.string().nullable().optional(),
  bringBackOn: z.string().nullable().optional(),
});

const undoBody = z.object({
  changeId: z.string(),
  undoes: z.string(),
});

const changeBody = z.object({ changeId: z.string() });

const editBody = z.object({
  changeId: z.string(),
  words: z.string().optional(),
  note: z.string().optional(),
  placeId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  dueOn: z.string().nullable().optional(),
  bringBackOn: z.string().nullable().optional(),
  openedAs: z.enum(["unsorted", "ready", "with_others", "later", "done", "trashed"]).optional(),
});

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

export function registerTaskRoutes(server: FastifyInstance, deps: TaskDeps): void {
  const guard = requiresSignIn(deps);
  const today = startsToday(deps);

  // AC-001.5: the list says only which thoughts have a note; the note loads when opened.
  server.get("/api/tasks", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const state = (request.query as Record<string, unknown> | undefined)?.["state"];
    if (state === "unsorted") return listUnsorted(deps.database.withAccount, accountId);
    if (state === "ready") return listReady(deps.database.withAccount, accountId, request.today);
    if (state === "coming_back") {
      return listComingBack(deps.database.withAccount, accountId, request.today);
    }
    if (state === "with_others" || state === "later" || state === "done" || state === "trashed") {
      const now = deps.now();
      const timeZone = await accountTimeZone(deps.database.accounts, accountId);
      return listState(deps.database.withAccount, accountId, state, now, timeZone);
    }
    return reply.code(422).send({ code: "invalid", fields: {} });
  });

  server.get("/api/tasks/counts", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const now = deps.now();
    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    return countStates(deps.database.withAccount, accountId, now, timeZone, request.today);
  });

  server.get("/api/tasks/:id", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    const task = await getTask(deps.database.withAccount, accountId, id, request.today);
    if (!task) return reply.code(404).send({ code: "not_found" });
    return task;
  });

  // AC-003.8: only the fields someone changed, so two devices don't overwrite each other.
  server.patch("/api/tasks/:id", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isTaskId(id)) return reply.code(404).send({ code: "not_found" });

    const body = editBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isChangeId(body.data.changeId)) {
      return reply.code(422).send({ code: "invalid", fields: { changeId: "invalid" } });
    }

    const result = await editTask(
      deps.database.withAccount,
      accountId,
      {
        id,
        changeId: body.data.changeId,
        ...(body.data.words === undefined ? {} : { words: body.data.words }),
        ...(body.data.note === undefined ? {} : { note: body.data.note }),
        ...(body.data.placeId === undefined ? {} : { placeId: body.data.placeId }),
        ...(body.data.projectId === undefined ? {} : { projectId: body.data.projectId }),
        ...(body.data.dueOn === undefined ? {} : { dueOn: body.data.dueOn }),
        ...(body.data.bringBackOn === undefined ? {} : { bringBackOn: body.data.bringBackOn }),
        ...(body.data.openedAs === undefined ? {} : { openedAs: body.data.openedAs }),
        today: request.today,
      },
      deps.now(),
    );
    if (!result.ok) {
      if (
        result.code === "not_found" ||
        result.code === "place_not_found" ||
        result.code === "project_not_found"
      ) {
        return reply.code(404).send({ code: result.code });
      }
      if (result.code === "project_not_active") {
        return reply.code(409).send({ code: "project_not_active" });
      }
      if (result.code === "came_back") return reply.code(409).send({ code: "came_back" });
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return { ...result.task, droppedBringBackOn: result.droppedBringBackOn };
  });

  server.post("/api/tasks", { preHandler: [guard, today] }, async (request, reply) => {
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

  // AC-002.1 to AC-002.3: the card's one save, carrying the change ID made on the device.
  server.post("/api/tasks/:id/sort", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isTaskId(id)) return reply.code(404).send({ code: "not_found" });

    const body = sortBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isChangeId(body.data.changeId)) {
      return reply.code(422).send({ code: "invalid", fields: { changeId: "invalid" } });
    }

    const now = deps.now();
    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    const result = await sortTask(
      deps.database.withAccount,
      accountId,
      {
        id,
        changeId: body.data.changeId,
        words: body.data.words,
        today: localDay(now.toISOString(), timeZone),
        ...(body.data.placeId === undefined ? {} : { placeId: body.data.placeId }),
        ...(body.data.withWhom === undefined ? {} : { withWhom: body.data.withWhom }),
        ...(body.data.project === undefined ? {} : { project: body.data.project }),
        ...(body.data.dueOn === undefined ? {} : { dueOn: body.data.dueOn }),
        ...(body.data.bringBackOn === undefined ? {} : { bringBackOn: body.data.bringBackOn }),
      },
      now,
    );
    if (!result.ok) {
      if (
        result.code === "not_found" ||
        result.code === "place_not_found" ||
        result.code === "project_not_found"
      ) {
        return reply.code(404).send({ code: result.code });
      }
      if (result.code === "already_sorted" || result.code === "project_not_active") {
        return reply.code(409).send({ code: result.code });
      }
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return result.task;
  });

  // AC-003.2: the three quick actions on a card, all or nothing.
  server.post("/api/tasks/:id/move", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isTaskId(id)) return reply.code(404).send({ code: "not_found" });

    const body = moveBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isChangeId(body.data.changeId)) {
      return reply.code(422).send({ code: "invalid", fields: { changeId: "invalid" } });
    }

    const now = deps.now();
    const timeZone = await accountTimeZone(deps.database.accounts, accountId);
    const result = await moveTask(
      deps.database.withAccount,
      accountId,
      {
        id,
        changeId: body.data.changeId,
        to: body.data.to,
        today: localDay(now.toISOString(), timeZone),
        ...(body.data.words === undefined ? {} : { words: body.data.words }),
        ...(body.data.placeId === undefined ? {} : { placeId: body.data.placeId }),
        ...(body.data.withWhom === undefined ? {} : { withWhom: body.data.withWhom }),
        ...(body.data.project === undefined ? {} : { project: body.data.project }),
        ...(body.data.dueOn === undefined ? {} : { dueOn: body.data.dueOn }),
        ...(body.data.bringBackOn === undefined ? {} : { bringBackOn: body.data.bringBackOn }),
        ...(body.data.openedAs === undefined ? {} : { openedAs: body.data.openedAs }),
      },
      now,
    );
    if (!result.ok) {
      if (
        result.code === "not_found" ||
        result.code === "place_not_found" ||
        result.code === "project_not_found"
      ) {
        return reply.code(404).send({ code: result.code });
      }
      if (
        result.code === "wrong_state" ||
        result.code === "project_not_active" ||
        result.code === "came_back"
      ) {
        return reply.code(409).send({ code: result.code });
      }
      return reply.code(422).send({ code: "invalid", fields: result.fields });
    }
    return {
      ...result.task,
      hiddenIn: result.hiddenIn,
      leftProject: result.leftProject,
      droppedBringBackOn: result.droppedBringBackOn,
    };
  });

  // AC-003.7: putting a trashed task back where it was.
  server.post("/api/tasks/:id/restore", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isTaskId(id)) return reply.code(404).send({ code: "not_found" });

    const body = undoBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    const fields: Record<string, string> = {};
    if (!isChangeId(body.data.changeId)) fields["changeId"] = "invalid";
    if (!isChangeId(body.data.undoes)) fields["undoes"] = "invalid";
    if (Object.keys(fields).length > 0) return reply.code(422).send({ code: "invalid", fields });

    const result = await restoreTask(
      deps.database.withAccount,
      accountId,
      { id, changeId: body.data.changeId, undoes: body.data.undoes },
      deps.now(),
      request.today,
    );
    if (!result.ok) {
      if (result.code === "not_found" || result.code === "place_not_found") {
        return reply.code(404).send({ code: result.code });
      }
      return reply.code(409).send({ code: "changed" });
    }
    return {
      ok: true,
      task: result.task,
      placeReplaced: result.placeReplaced,
      hiddenIn: result.hiddenIn,
      leftProject: result.leftProject,
      comingBackOn: result.comingBackOn,
      returned: result.returned,
    };
  });

  // AC-002.9: ticking, and undoing it while the task is still on screen.
  server.post("/api/tasks/:id/done", { preHandler: [guard, today] }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const id = (request.params as { id?: string }).id ?? "";
    if (!isTaskId(id)) return reply.code(404).send({ code: "not_found" });

    const body = changeBody.safeParse(request.body);
    if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
    if (!isChangeId(body.data.changeId)) {
      return reply.code(422).send({ code: "invalid", fields: { changeId: "invalid" } });
    }

    const result = await finishTask(
      deps.database.withAccount,
      accountId,
      { id, changeId: body.data.changeId },
      deps.now(),
    );
    if (!result.ok) {
      if (result.code === "not_found") return reply.code(404).send({ code: "not_found" });
      return reply.code(409).send({ code: "changed" });
    }
    return result.task;
  });

  server.post(
    "/api/tasks/:id/undo-done",
    { preHandler: [guard, today] },
    async (request, reply) => {
      const accountId = accountOf(request);
      if (!accountId) return reply.code(401).send({ code: "signed_out" });

      const id = (request.params as { id?: string }).id ?? "";
      if (!isTaskId(id)) return reply.code(404).send({ code: "not_found" });

      const body = undoBody.safeParse(request.body);
      if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
      const fields: Record<string, string> = {};
      if (!isChangeId(body.data.changeId)) fields["changeId"] = "invalid";
      if (!isChangeId(body.data.undoes)) fields["undoes"] = "invalid";
      if (Object.keys(fields).length > 0) return reply.code(422).send({ code: "invalid", fields });

      const result = await undoFinish(
        deps.database.withAccount,
        accountId,
        { id, changeId: body.data.changeId, undoes: body.data.undoes },
        deps.now(),
        request.today,
      );
      if (!result.ok) {
        if (result.code === "not_found") return reply.code(404).send({ code: "not_found" });
        return reply.code(409).send({ code: "changed" });
      }
      return { ...result.task, hiddenIn: result.hiddenIn, leftProject: result.leftProject };
    },
  );

  // AC-002.5 and AC-003.3: undo puts the loose end back exactly as it was.
  server.post(
    "/api/tasks/:id/undo-card",
    { preHandler: [guard, today] },
    async (request, reply) => {
      const accountId = accountOf(request);
      if (!accountId) return reply.code(401).send({ code: "signed_out" });

      const id = (request.params as { id?: string }).id ?? "";
      if (!isTaskId(id)) return reply.code(404).send({ code: "not_found" });

      const body = undoBody.safeParse(request.body);
      if (!body.success) return reply.code(422).send({ code: "invalid", fields: {} });
      const fields: Record<string, string> = {};
      if (!isChangeId(body.data.changeId)) fields["changeId"] = "invalid";
      if (!isChangeId(body.data.undoes)) fields["undoes"] = "invalid";
      if (Object.keys(fields).length > 0) return reply.code(422).send({ code: "invalid", fields });

      const result = await undoCard(
        deps.database.withAccount,
        accountId,
        { id, changeId: body.data.changeId, undoes: body.data.undoes },
        deps.now(),
      );
      if (!result.ok) {
        if (result.code === "not_found") return reply.code(404).send({ code: "not_found" });
        return reply.code(409).send({ code: "changed" });
      }
      return {
        ...result.task,
        project: result.project,
        projectKept: result.projectKept,
      };
    },
  );
}
