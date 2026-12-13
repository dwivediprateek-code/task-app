import type { FastifyError, FastifyInstance, FastifyRequest } from "fastify";

/**
 * What may be written to a log about a failure. A database error's `detail` can hold an email,
 * so only the name, code and constraint are kept (conventions, "Logs").
 */
export type SafeError = { name: string; code?: string; constraint?: string };

export function safeError(error: unknown): SafeError {
  const source =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const text = (key: string): string | undefined => {
    const value = source[key];
    return typeof value === "string" ? value : undefined;
  };
  const code = text("code");
  const constraint = text("constraint");
  return {
    name: text("name") ?? "Error",
    ...(code ? { code } : {}),
    ...(constraint ? { constraint } : {}),
  };
}

/** The route pattern, never the address, so a record ID in it can't become a private detail. */
function routeOf(request: FastifyRequest): string {
  return request.routeOptions.url ?? "not found";
}

function recordIdOf(request: FastifyRequest): string | undefined {
  const params = request.params as Record<string, unknown> | undefined;
  const id = params?.["id"];
  return typeof id === "string" ? id : undefined;
}

/**
 * R-002 and the log rule: a surprise is logged without anything a person typed, and the screen
 * gets "Something went wrong" rather than an error's own words.
 */
export function registerErrorsAndLogs(server: FastifyInstance): void {
  server.setErrorHandler((error: FastifyError, request, reply) => {
    const status =
      typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 500
        ? error.statusCode
        : 500;
    request.log.error(
      { route: routeOf(request), status, ...safeError(error) },
      status === 500 ? "something went wrong" : "request refused",
    );
    reply.code(status).send({ code: status === 500 ? "server_error" : "bad_request" });
  });

  server.addHook("onResponse", async (request, reply) => {
    const recordId = recordIdOf(request);
    request.log.info(
      {
        route: routeOf(request),
        status: reply.statusCode,
        ms: Math.round(reply.elapsedTime),
        ...(recordId ? { recordId } : {}),
      },
      "request",
    );
  });
}
