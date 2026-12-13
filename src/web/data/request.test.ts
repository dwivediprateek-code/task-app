import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { request } from "./request.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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
