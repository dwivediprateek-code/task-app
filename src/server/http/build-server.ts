import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Writable } from "node:stream";
import helmet from "@fastify/helmet";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance, LogController } from "fastify";
import type { Health } from "../../shared/health.ts";
import { registerErrorsAndLogs } from "./errors-and-logs.ts";

const screens = join(import.meta.dirname, "../../../dist/web");

type Options = {
  databaseIsUp: () => Promise<boolean>;
  log?: boolean;
  /** Only tests give this: where their log lines go. */
  logStream?: Writable;
  /** Only tests give this: they need HTTPS because the sign-in cookie always asks for it. */
  https?: { key: Buffer; cert: Buffer };
};

export async function buildServer({
  databaseIsUp,
  log = false,
  logStream,
  https,
}: Options): Promise<FastifyInstance> {
  const server = Fastify({
    logger: log ? (logStream ? { level: "info", stream: logStream } : true) : false,
    // R-002: Fastify's own request lines can hold more than the log rule allows.
    logController: new LogController({ disableRequestLogging: true }),
    ...(https ? { https } : {}),
  });

  registerErrorsAndLogs(server);

  await server.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    // Acts on the whole computer name, so it would force the owner's other apps to HTTPS.
    strictTransportSecurity: false,
  });

  server.get("/api/health", async (_request, reply): Promise<Health> => {
    const up = await databaseIsUp();
    if (!up) reply.code(503);
    return { database: up ? "connected" : "unreachable" };
  });

  // While developing, Vite serves the screens and this folder may not exist.
  if (existsSync(screens)) {
    await server.register(fastifyStatic, { root: screens });
  }

  return server;
}
