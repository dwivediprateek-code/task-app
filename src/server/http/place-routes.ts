import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import { listPlaces } from "../features/places/index.ts";
import { requiresSignIn } from "./signed-in.ts";

export type PlaceDeps = { database: Database; config: Config; now: () => Date };

function accountOf(request: FastifyRequest): string | null {
  return request.accountId;
}

export function registerPlaceRoutes(server: FastifyInstance, deps: PlaceDeps): void {
  const guard = requiresSignIn(deps);

  // AC-002.7: the places come in the person's own order, with the colour for each button.
  server.get("/api/places", { preHandler: guard }, async (request, reply) => {
    const accountId = accountOf(request);
    if (!accountId) return reply.code(401).send({ code: "signed_out" });
    return listPlaces(deps.database.withAccount, accountId);
  });
}
