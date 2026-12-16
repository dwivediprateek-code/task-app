import { afterEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { connection, createConnection } from "./connection.ts";
import { request } from "./request.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  connection.reportAnswer(200, "test");
});

const answerWith = (status: number, headers: Record<string, string>, body = "{}") =>
  vi.fn(async () => new Response(body, { status, headers }));

describe("AC-010.6 the connection is decided by what came back", () => {
  test("an answer from this app means connected, including a refused change", async () => {
    vi.stubGlobal(
      "fetch",
      answerWith(422, { "content-type": "application/json", "taskapp-version": "v1" }),
    );
    const answer = await request("/api/tasks", null);
    expect(answer.ok).toBe(false);
    expect(connection.getSnapshot().online).toBe(true);
  });

  test("a successful answer with the version header is connected", async () => {
    vi.stubGlobal(
      "fetch",
      answerWith(
        200,
        { "content-type": "application/json", "taskapp-version": "v1" },
        JSON.stringify({ ok: true }),
      ),
    );
    const answer = await request("/api/health", z.object({ ok: z.boolean() }));
    expect(answer).toEqual({ ok: true, data: { ok: true } });
    expect(connection.getSnapshot().online).toBe(true);
  });

  test("a 5xx from this app is a connection problem and returns unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      answerWith(503, { "content-type": "application/json", "taskapp-version": "v1" }),
    );
    const answer = await request("/api/health", null);
    expect(answer).toEqual({ ok: false, status: 0, code: "unreachable" });
    expect(connection.getSnapshot().online).toBe(false);
  });

  test("an answer without the version header is someone else's page", async () => {
    vi.stubGlobal(
      "fetch",
      answerWith(200, { "content-type": "text/html" }, "<html>Wi-Fi sign-in</html>"),
    );
    const answer = await request("/api/health", null);
    expect(answer).toEqual({ ok: false, status: 0, code: "unreachable" });
    expect(connection.getSnapshot().online).toBe(false);
  });

  test("fetch throwing is a connection problem", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const answer = await request("/api/health", null);
    expect(answer).toEqual({ ok: false, status: 0, code: "unreachable" });
    expect(connection.getSnapshot().online).toBe(false);
  });

  test("no answer in 10 seconds is a connection problem", async () => {
    const controller = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError")),
            );
          }),
      ),
    );
    const pending = request("/api/health", null);
    controller.abort();
    await expect(pending).resolves.toEqual({ ok: false, status: 0, code: "unreachable" });
    expect(connection.getSnapshot().online).toBe(false);
  });

  test("the state remembers when it changed", () => {
    let now = 1000;
    const store = createConnection(() => now);
    expect(store.getSnapshot()).toEqual({ online: true, since: 1000 });
    now = 2000;
    store.reportUnreachable();
    expect(store.getSnapshot()).toEqual({ online: false, since: 2000 });
    now = 3000;
    store.reportUnreachable();
    expect(store.getSnapshot()).toEqual({ online: false, since: 2000 });
    now = 4000;
    store.reportAnswer(200, "v1");
    expect(store.getSnapshot()).toEqual({ online: true, since: 4000 });
  });
});
