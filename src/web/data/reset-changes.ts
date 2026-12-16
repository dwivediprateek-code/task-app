import type { QueryClient } from "@tanstack/react-query";
import { uuidv7 } from "uuidv7";
import { queryClient } from "./query-client.ts";
import { refreshResetSummary } from "./refresh.ts";
import type { Answer } from "./request.ts";
import { forgetSeenReset } from "./reset-session.ts";
import {
  answerResetItem,
  type ClearAnswer,
  clearResetStep,
  dismissResetReminder,
  endReset,
  type ResetSummary,
  type ResetView,
  redoReset,
  startReset,
} from "./resets.ts";
import { pageAccountNow } from "./session.ts";
import { resetSummaryKey, resetViewKey } from "./use-reset.ts";

export type ResetChanges = {
  start: () => Promise<Answer<ResetView>>;
  clear: (input: {
    id: string;
    step: number;
    result: "clear" | "skipped";
  }) => Promise<Answer<ClearAnswer>>;
  answer: (input: { id: string; step: 4 | 5; itemId: string }) => Promise<Answer<ResetView>>;
  redo: (input: { id: string }) => Promise<Answer<ResetView>>;
  end: (input: { id: string }) => Promise<Answer<ResetView>>;
  dismiss: () => Promise<Answer<ResetSummary>>;
  hasChanges: () => boolean;
  forget: () => void;
};

/** A save that fails this way is worth retrying with the same change ID. */
function keepForRetry(answer: { ok: boolean; status?: number }): boolean {
  return !answer.ok && (answer.status === 0 || (answer.status ?? 0) >= 500);
}

/**
 * AC-006.13: one change at a time. Every answer puts the view it came with into the cache, so the
 * screen never asks again for what it just did, and refreshes the summary. A start keeps its ID
 * for a retry, so pressing twice starts one reset.
 */
export function createResetChanges({
  accountId,
  client,
  makeId,
  start,
  clear,
  answer,
  redo,
  end,
  dismiss,
}: {
  accountId: () => string | null;
  client: QueryClient;
  makeId: () => string;
  start: (input: { id: string }) => Promise<Answer<ResetView>>;
  clear: (input: {
    id: string;
    step: number;
    result: "clear" | "skipped";
  }) => Promise<Answer<ClearAnswer>>;
  answer: (input: { id: string; step: 4 | 5; itemId: string }) => Promise<Answer<ResetView>>;
  redo: (input: { id: string }) => Promise<Answer<ResetView>>;
  end: (input: { id: string }) => Promise<Answer<ResetView>>;
  dismiss: () => Promise<Answer<ResetSummary>>;
}): ResetChanges {
  const running = new Map<string, Promise<unknown>>();
  let startId: string | null = null;

  function putView(view: ResetView): void {
    const account = accountId();
    if (account) client.setQueryData(resetViewKey(account), view);
  }

  async function run<T>(key: string, send: () => Promise<Answer<T>>, saved: (data: T) => void) {
    if (running.has(key)) return running.get(key) as Promise<Answer<T>>;

    const promise = (async () => {
      const answer = await send();
      if (answer.ok) {
        saved(answer.data);
        const account = accountId();
        if (account) await refreshResetSummary(client, account);
      }
      return answer;
    })();
    running.set(key, promise);
    try {
      return await promise;
    } finally {
      running.delete(key);
    }
  }

  return {
    start() {
      const id = startId ?? makeId();
      startId = id;
      return run(
        "start",
        async () => {
          const answer = await start({ id });
          if (answer.ok || !keepForRetry(answer)) startId = null;
          return answer;
        },
        putView,
      );
    },
    clear(input) {
      return run(
        `clear:${input.id}:${input.step}`,
        async () => {
          const answer = await clear(input);
          if (answer.ok) putView(answer.data.view);
          return answer;
        },
        () => undefined,
      );
    },
    answer(input) {
      return run(`answer:${input.id}:${input.step}:${input.itemId}`, () => answer(input), putView);
    },
    redo(input) {
      return run(`redo:${input.id}`, () => redo(input), putView);
    },
    end(input) {
      return run(`end:${input.id}`, () => end(input), putView);
    },
    dismiss() {
      return run("dismiss", dismiss, (summary) => {
        const account = accountId();
        if (account) client.setQueryData(resetSummaryKey(account), summary);
      });
    },
    hasChanges() {
      return startId !== null || running.size > 0;
    },
    forget() {
      startId = null;
      running.clear();
      forgetSeenReset();
    },
  };
}

export const resetChanges = createResetChanges({
  accountId: () => pageAccountNow()?.id ?? null,
  client: queryClient,
  makeId: () => uuidv7(),
  start: ({ id }) => startReset(id),
  clear: (input) => clearResetStep(input.id, input.step, input.result),
  answer: (input) => answerResetItem(input.id, input.step, input.itemId),
  redo: ({ id }) => redoReset(id),
  end: ({ id }) => endReset(id),
  dismiss: () => dismissResetReminder(),
});
