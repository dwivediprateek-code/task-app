import { existsSync } from "node:fs";
import type { Writable } from "node:stream";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance, LogController, type RouteOptions } from "fastify";
import type { Health } from "../../shared/health.ts";
import { readAppVersion, screensFolder } from "../app-version.ts";
import type { Config } from "../config.ts";
import type { Database } from "../db/open-database.ts";
import {
  defaultPasswordCost,
  hashPassword,
  type PasswordHasher,
} from "../features/accounts/index.ts";
import { registerErrorsAndLogs } from "./errors-and-logs.ts";
import { isOwnAddress } from "./own-address.ts";
import { registerPasswordRoutes } from "./password-routes.ts";
import { registerPlaceRoutes } from "./place-routes.ts";
import { registerProjectRoutes } from "./project-routes.ts";
import { registerResetRoutes } from "./reset-routes.ts";
import { registerSessionRoutes } from "./session-routes.ts";
import { registerSettingsRoutes } from "./settings-routes.ts";
import { registerTaskRoutes } from "./task-routes.ts";

type Options = {
  database: Database;
  config: Config;
  /** Only tests give the next three: a fixed clock, a fast hash and a throwaway certificate. */
  now?: () => Date;
  passwordCost?: number;
  https?: { key: Buffer; cert: Buffer };
  log?: boolean;
  /** Only tests give this: where their log lines go. */
  logStream?: Writable;
  /** Only the every-route test gives this: it needs to see each route as it is added. */
  onRoute?: (route: RouteOptions) => void;
  /** Only tests give this: a hasher that can wait, so a race can be held open. */
  hasher?: PasswordHasher;
  /** Only tests give this: where the built screens live. */
  screens?: string;
};

export async function buildServer({
  database,
  config,
  now = () => new Date(),
  passwordCost = defaultPasswordCost,
  https,
  log = false,
  logStream,
  onRoute,
  hasher,
  screens = screensFolder,
}: Options): Promise<FastifyInstance> {
  // AC-010.10: one version for every answer, read once when this server starts.
  const appVersion = readAppVersion(screens);
  const server = Fastify({
    logger: log ? (logStream ? { level: "info", stream: logStream } : true) : false,
    // R-002: Fastify's own request lines can hold more than the log rule allows.
    logController: new LogController({ disableRequestLogging: true }),
    ...(https ? { https } : {}),
  });

  server.decorateRequest("accountId", null);
  server.decorateRequest("today", "");
  server.decorateRequest("timeZone", "");
  if (onRoute) server.addHook("onRoute", onRoute);
  registerErrorsAndLogs(server);

  // AC-001.10: a change is accepted only from this copy's own address, on every route.
  server.addHook("onRequest", async (request, reply) => {
    if (!isOwnAddress(config.APP_ORIGINS, request.method, request.headers.origin)) {
      return reply.code(403).send({ code: "wrong_address" });
    }
  });

  // Every answer that can hold a person's data is fresh from the server, and a screen is never stale.
  // AC-010.10: every answer says which version of the app it came from, including errors and 404s.
  // The worker, its file list and the manifest are always rechecked so a new version is found.
  server.addHook("onSend", async (request, reply) => {
    reply.header("taskapp-version", appVersion);
    const path = request.url.split("?")[0];
    if (path === "/sw.js" || path === "/version.json" || path === "/manifest.webmanifest") {
      reply.header("cache-control", "no-cache");
      return;
    }
    if (request.url.startsWith("/api")) {
      reply.header("cache-control", "no-store");
      return;
    }
    if (String(reply.getHeader("content-type") ?? "").startsWith("text/html")) {
      reply.header("cache-control", "no-cache");
    }
  });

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
  await server.register(cookie);

  server.get("/api/health", async (_request, reply): Promise<Health> => {
    const up = await database.isUp();
    if (!up) reply.code(503);
    return { database: up ? "connected" : "unreachable" };
  });

  const unknownEmailHash = await hashPassword("nobody signed up with this", passwordCost);
  registerSessionRoutes(server, {
    database,
    config,
    now,
    passwordCost,
    unknownEmailHash,
    ...(hasher ? { hasher } : {}),
  });
  registerPasswordRoutes(server, {
    database,
    config,
    now,
    passwordCost,
    ...(hasher ? { hasher } : {}),
  });
  registerPlaceRoutes(server, { database, config, now });
  registerProjectRoutes(server, { database, config, now });
  registerResetRoutes(server, { database, config, now });
  registerSettingsRoutes(server, { database, config, now });
  registerTaskRoutes(server, { database, config, now });

  // While developing, Vite serves the screens and this folder may not exist.
  if (existsSync(screens)) {
    await server.register(fastifyStatic, { root: screens });
    // Every address in this app shows a screen; the browser router picks which one (AC-001.2).
    server.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith("/api")) return reply.code(404).send({ code: "not_found" });
      if (request.method !== "GET" && request.method !== "HEAD") {
        return reply.code(404).send({ code: "not_found" });
      }
      return reply.header("cache-control", "no-cache").sendFile("index.html");
    });
  } else {
    server.setNotFoundHandler((_request, reply) => reply.code(404).send({ code: "not_found" }));
  }

  return server;
}
