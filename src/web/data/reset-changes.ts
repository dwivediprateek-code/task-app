import type { QueryClient } from "@tanstack/react-query";
import { uuidv7 } from "uuidv7";
import { queryClient } from "./query-client.ts";
import { refreshResetSummary } from "./refresh.ts";
import { type Answer, mayHaveSaved } from "./request.ts";
import {
  forgetAllLeaving,
  forgetLeaving,
  forgetSeenReset,
  noteLeaving,
  type StepPlace,
} from "./reset-session.ts";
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
  answer: (input: {
    id: string;
    step: 4 | 5;
    itemId: string;
    /** Only the last item's answer can end the step; after any other, another device moved it. */
    lastOne: boolean;
  }) => Promise<Answer<ResetView>>;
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

  /** Cancelling first keeps a view asked for before this change from replacing it. */
  async function putView(view: ResetView): Promise<void> {
    const account = accountId();
    if (!account) return;
    await client.cancelQueries({ queryKey: resetViewKey(account) });
    client.setQueryData(resetViewKey(account), view);
  }

  /**
   * Remembers that this device asked to leave a step, before sending, so a view read meanwhile
   * isn't taken for another device's. A refusal, or a step that didn't move, takes it back. A lost
   * answer keeps it, because the server may have done it.
   */
  async function leave<T>(
    id: string,
    step: StepPlace,
    send: () => Promise<Answer<T>>,
    moved: (data: T) => boolean,
  ): Promise<Answer<T>> {
    noteLeaving(id, step);
    const answer = await send();
    if (answer.ok ? !moved(answer.data) : !mayHaveSaved(answer)) forgetLeaving(id, step);
    return answer;
  }

  function movedFrom(id: string, step: StepPlace) {
    return (view: ResetView) => view.reset?.id !== id || view.reset.at !== step;
  }

  async function run<T>(
    key: string,
    send: () => Promise<Answer<T>>,
    saved: (data: T) => void | Promise<void>,
  ) {
    if (running.has(key)) return running.get(key) as Promise<Answer<T>>;

    const promise = (async () => {
      const answer = await send();
      if (answer.ok) {
        await saved(answer.data);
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
        () =>
          leave(
            input.id,
            input.step,
            () => clear(input),
            ({ movedOn }) => !movedOn,
          ),
        ({ view }) => putView(view),
      );
    },
    answer(input) {
      return run(
        `answer:${input.id}:${input.step}:${input.itemId}`,
        () =>
          input.lastOne
            ? leave(input.id, input.step, () => answer(input), movedFrom(input.id, input.step))
            : answer(input),
        putView,
      );
    },
    redo(input) {
      return run(
        `redo:${input.id}`,
        () => leave(input.id, "skipped", () => redo(input), movedFrom(input.id, "skipped")),
        putView,
      );
    },
    end(input) {
      return run(
        `end:${input.id}`,
        () => leave(input.id, "skipped", () => end(input), movedFrom(input.id, "skipped")),
        putView,
      );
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
      forgetAllLeaving();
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
