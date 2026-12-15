import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { countPlaceTasks, deletePlace } from "../features/place-changes/index.ts";
import {
  addPlace,
  listPlaces,
  movePlace,
  recolourPlace,
  renamePlace,
} from "../features/places/index.ts";
import { requiresSignIn } from "./signed-in.ts";

export type PlaceDeps = { database: Database; config: Config; now: () => Date };

const addBody = z.object({ id: z.unknown(), name: z.unknown(), colour: z.unknown() });
const renameBody = z.object({ name: z.unknown() });
const colourBody = z.object({ colour: z.unknown() });
const positionBody = z.object({ position: z.unknown() });

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

function paramId(request: FastifyRequest): string {
  return (request.params as { id?: string }).id ?? "";
}

export function registerPlaceRoutes(server: FastifyInstance, deps: PlaceDeps): void {
  const guard = requiresSignIn(deps);

  // AC-002.7 and AC-009.1: the places come in the person's own order, with colour and isAnywhere.
  server.get("/api/places", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    return listPlaces(deps.database.withAccount, accountId);
  });

  // AC-009.1 and AC-009.12: add a place with a device-made ID; repeat returns 200.
  server.post("/api/places", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const body = addBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ code: "name_empty" });

    const outcome = await addPlace(deps.database.withAccount, accountId, body.data, deps.now());
    if (!outcome.ok) {
      if (
        outcome.code === "name_taken" ||
        outcome.code === "colour_taken" ||
        outcome.code === "too_many" ||
        outcome.code === "id_taken"
      ) {
        return reply.code(409).send({ code: outcome.code });
      }
      return reply.code(400).send({ code: outcome.code });
    }
    return reply.code(outcome.created ? 201 : 200).send(outcome.place);
  });

  // AC-009.2 and AC-009.6: rename a place other than Anywhere.
  server.patch("/api/places/:id", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const body = renameBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ code: "name_empty" });

    const outcome = await renamePlace(
      deps.database.withAccount,
      accountId,
      { id: paramId(request), name: body.data.name },
      deps.now(),
    );
    if (!outcome.ok) {
      if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
      if (outcome.code === "name_taken" || outcome.code === "anywhere_fixed") {
        return reply.code(409).send({ code: outcome.code });
      }
      return reply.code(400).send({ code: outcome.code });
    }
    return outcome.place;
  });

  // AC-009.3: assign a colour, swapping in one statement when another place already has it.
  server.post("/api/places/:id/colour", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const body = colourBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ code: "colour_unknown" });

    const outcome = await recolourPlace(
      deps.database.withAccount,
      accountId,
      { id: paramId(request), colour: body.data.colour },
      deps.now(),
    );
    if (!outcome.ok) {
      if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
      return reply.code(400).send({ code: outcome.code });
    }
    return { place: outcome.place, swappedWith: outcome.swappedWith };
  });

  // AC-009.4: move a place to a 0-based position, clamped to the list.
  server.post("/api/places/:id/position", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    const body = positionBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ code: "invalid_position" });

    const outcome = await movePlace(
      deps.database.withAccount,
      accountId,
      { id: paramId(request), position: body.data.position },
      deps.now(),
    );
    if (!outcome.ok) {
      if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
      return reply.code(400).send({ code: outcome.code });
    }
    return outcome.places;
  });

  // AC-009.5: count tasks (in every state) at this place before confirming delete.
  server.get("/api/places/:id/tasks", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const outcome = await countPlaceTasks(deps.database.withAccount, accountId, paramId(request));
    if (!outcome.ok) return reply.code(404).send({ code: "not_found" });
    return { count: outcome.count };
  });

  // AC-009.5 and AC-009.6: move all tasks to Anywhere, delete the place, and renumber.
  server.delete("/api/places/:id", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });

    const outcome = await deletePlace(
      deps.database.withAccount,
      accountId,
      paramId(request),
      deps.now(),
    );
    if (!outcome.ok) {
      if (outcome.code === "not_found") return reply.code(404).send({ code: "not_found" });
      return reply.code(409).send({ code: outcome.code });
    }
    return { moved: outcome.moved };
  });
}
