import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { request } from "./request.ts";
import { forgetToday, todayNow } from "./today.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("a failed answer keeps the question's counts", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ code: "choose", counts: { tasks: 3, done: 1 } }), {
          status: 409,
          headers: { "content-type": "application/json", "taskapp-version": "v1" },
        }),
    ),
  );

  const answer = await request("/api/projects/1/move", null, { method: "POST" });
  expect(answer).toEqual({
    ok: false,
    status: 409,
    code: "choose",
    counts: { tasks: 3, done: 1 },
  });
});

test("AC-007.3 a paused answer keeps the minutes left", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ code: "paused", minutes: 12 }), {
          status: 429,
          headers: { "content-type": "application/json", "taskapp-version": "v1" },
        }),
    ),
  );

  const answer = await request("/api/session", null, { method: "POST" });
  expect(answer).toEqual({ ok: false, status: 429, code: "paused", minutes: 12 });
});

test("AC-001.7 no answer in 10 seconds is a failure, not a wait forever", async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout");
  timeout.mockReturnValue(controller.signal);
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

  const answer = request("/api/session", z.object({ account: z.unknown() }));
  expect(timeout).toHaveBeenCalledWith(10_000);
  controller.abort();
  await expect(answer).resolves.toEqual({ ok: false, status: 0, code: "unreachable" });
});

test("AC-005.11 every answer tells the screen which day the server thinks it is", async () => {
  forgetToday();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "taskapp-today": "2026-12-15",
            "taskapp-version": "v1",
          },
        }),
    ),
  );

  await request("/api/tasks?state=ready", z.object({ ok: z.boolean() }));
  expect(todayNow()).toBe("2026-12-15");
  forgetToday();
});
