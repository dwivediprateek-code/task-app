import { QueryClient } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import type { Answer } from "./request.ts";
import { createResetChanges } from "./reset-changes.ts";
import { askedToLeave } from "./reset-session.ts";
import type { ClearAnswer, ResetSummary, ResetView } from "./resets.ts";

const account = "account-1";

function view(id = "reset-1"): ResetView {
  return {
    week: { startsOn: "2026-12-13", nextStartsOn: "2026-12-20", counted: false },
    reset: {
      id,
      results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
      at: 1,
      left: 1,
      weeks: null,
      projects: null,
      items: null,
    },
    ended: null,
    now: { looseEnds: 1, stuck: 0 },
  };
}

function summary(): ResetSummary {
  return { line: "due", finished: null };
}

function changesOf({
  start = vi.fn(async () => ({ ok: true as const, data: view("started") })),
  clear = vi.fn(async () => ({
    ok: true as const,
    data: { view: view("cleared"), movedOn: false },
  })),
  makeId = vi.fn(() => "reset-1"),
  answer = vi.fn(async () => ({ ok: true as const, data: view() })),
  client = new QueryClient(),
}: {
  answer?: ReturnType<typeof vi.fn>;
  start?: ReturnType<typeof vi.fn>;
  clear?: ReturnType<typeof vi.fn>;
  makeId?: ReturnType<typeof vi.fn>;
  client?: QueryClient;
} = {}) {
  return {
    client,
    makeId,
    start,
    clear,
    changes: createResetChanges({
      accountId: () => account,
      client,
      makeId: makeId as () => string,
      start: start as never,
      clear: clear as never,
      answer: answer as never,
      redo: vi.fn(async () => ({ ok: true as const, data: view() })),
      end: vi.fn(async () => ({ ok: true as const, data: view() })),
      dismiss: vi.fn(async () => ({ ok: true as const, data: summary() })),
    }),
  };
}

describe("one reset change at a time", () => {
  test("a retry after a lost start keeps its ID", async () => {
    const start = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 0, code: "unreachable" })
      .mockResolvedValueOnce({ ok: true, data: view("started") });
    const { changes, makeId } = changesOf({ start });
    await changes.start();
    await changes.start();
    expect(start.mock.calls[0]?.[0]).toEqual({ id: "reset-1" });
    expect(start.mock.calls[1]?.[0]).toEqual({ id: "reset-1" });
    expect(makeId).toHaveBeenCalledTimes(1);
  });

  test("a start that is refused makes a new ID next time", async () => {
    const start = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 422, code: "invalid" })
      .mockResolvedValueOnce({ ok: true, data: view("started") });
    const makeId = vi.fn().mockReturnValueOnce("reset-1").mockReturnValueOnce("reset-2");
    const { changes } = changesOf({ start, makeId });
    await changes.start();
    await changes.start();
    expect(start.mock.calls[1]?.[0]).toEqual({ id: "reset-2" });
  });

  test("pressing the same answer twice sends it once", async () => {
    let resolve!: (answer: Answer<ClearAnswer>) => void;
    const clear = vi.fn(
      () =>
        new Promise<Answer<ClearAnswer>>((done) => {
          resolve = done;
        }),
    );
    const { changes } = changesOf({ clear });
    const first = changes.clear({ id: "reset-1", step: 1, result: "clear" });
    const second = changes.clear({ id: "reset-1", step: 1, result: "clear" });
    expect(clear).toHaveBeenCalledTimes(1);
    resolve({ ok: true, data: { view: view("cleared"), movedOn: false } });
    await Promise.all([first, second]);
  });

  test("forget clears the kept start ID", async () => {
    const start = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, code: "server_error" })
      .mockResolvedValueOnce({ ok: true, data: view("started") });
    const makeId = vi.fn().mockReturnValueOnce("reset-1").mockReturnValueOnce("reset-2");
    const { changes } = changesOf({ start, makeId });
    await changes.start();
    changes.forget();
    await changes.start();
    expect(start.mock.calls[1]?.[0]).toEqual({ id: "reset-2" });
  });

  test("every answer puts its view in this account's cache and refreshes the summary", async () => {
    const { changes, client } = changesOf();
    client.setQueryData(["resets", account, "summary"], summary());
    await changes.clear({ id: "reset-1", step: 1, result: "clear" });
    expect(client.getQueryData(["resets", account, "view"])).toMatchObject({
      reset: { id: "cleared" },
    });
    expect(client.getQueryState(["resets", account, "summary"])?.isInvalidated).toBe(true);
  });

  test("dismissing puts the answered summary in the cache", async () => {
    const { changes, client } = changesOf();
    await changes.dismiss();
    expect(client.getQueryData(["resets", account, "summary"])).toEqual(summary());
  });
});

describe("AC-006.13 which steps this device asked to leave", () => {
  test("a step it cleared was its own doing", async () => {
    const { changes } = changesOf();
    await changes.clear({ id: "own", step: 1, result: "clear" });
    expect(askedToLeave("own", 1)).toBe(true);
  });

  test("a step another device had already moved wasn't", async () => {
    const clear = vi.fn(async () => ({ ok: true, data: { view: view("moved"), movedOn: true } }));
    const { changes } = changesOf({ clear });
    await changes.clear({ id: "moved", step: 1, result: "clear" });
    expect(askedToLeave("moved", 1)).toBe(false);
  });

  test("a refused clear isn't, but a lost answer may have been saved", async () => {
    const clear = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 409, code: "not_clear" })
      .mockResolvedValueOnce({ ok: false, status: 0, code: "unreachable" });
    const { changes } = changesOf({ clear });
    await changes.clear({ id: "lost", step: 1, result: "clear" });
    expect(askedToLeave("lost", 1)).toBe(false);
    await changes.clear({ id: "lost", step: 1, result: "clear" });
    expect(askedToLeave("lost", 1)).toBe(true);
  });

  test("an answer moves the step only when its item was the last one", async () => {
    const { changes } = changesOf();
    await changes.answer({ id: "two-left", step: 4, itemId: "a", lastOne: false });
    expect(askedToLeave("two-left", 4)).toBe(false);
    const lost = changesOf({
      answer: vi.fn(async () => ({ ok: false, status: 0, code: "unreachable" })),
    });
    await lost.changes.answer({ id: "two-left", step: 4, itemId: "a", lastOne: false });
    expect(askedToLeave("two-left", 4)).toBe(false);
    await changes.answer({ id: "one-left", step: 4, itemId: "a", lastOne: true });
    expect(askedToLeave("one-left", 4)).toBe(true);
  });

  test("forget drops them with the account", async () => {
    const { changes } = changesOf();
    await changes.clear({ id: "gone", step: 1, result: "clear" });
    changes.forget();
    expect(askedToLeave("gone", 1)).toBe(false);
  });
});

test("a view asked for before a change can't replace the one the change answered with", async () => {
  const { changes, client } = changesOf();
  let answerOld!: (old: ResetView) => void;
  const old = client
    .fetchQuery({
      queryKey: ["resets", account, "view"],
      queryFn: () =>
        new Promise<ResetView>((done) => {
          answerOld = done;
        }),
    })
    .catch(() => undefined);
  await changes.clear({ id: "reset-1", step: 1, result: "clear" });
  answerOld(view("old"));
  await old;
  expect(client.getQueryData(["resets", account, "view"])).toMatchObject({
    reset: { id: "cleared" },
  });
});
