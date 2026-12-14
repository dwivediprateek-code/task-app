import { useSyncExternalStore } from "react";

/** AC-004.2: what is half-typed in a project's "Add a step" box, kept while its page is open. */
export type StepDraft = { words: string; placeId: string | null };

const empty: StepDraft = { words: "", placeId: null };

export type StepDrafts = {
  get: (projectId: string) => StepDraft;
  setWords: (projectId: string, words: string) => void;
  setPlace: (projectId: string, placeId: string | null) => void;
  /** A saved step clears its own box, ready for the next one. */
  clear: (projectId: string) => void;
  forget: () => void;
  subscribe: (listener: () => void) => () => void;
};

/** In memory, per project, so a refresh never sends half a step to the server. */
export function createStepDrafts(): StepDrafts {
  let drafts = new Map<string, StepDraft>();
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function change(projectId: string, patch: Partial<StepDraft>): void {
    const current = drafts.get(projectId) ?? empty;
    drafts = new Map(drafts);
    drafts.set(projectId, { ...current, ...patch });
    notify();
  }

  return {
    get(projectId) {
      return drafts.get(projectId) ?? empty;
    },
    setWords(projectId, words) {
      change(projectId, { words });
    },
    setPlace(projectId, placeId) {
      change(projectId, { placeId });
    },
    clear(projectId) {
      if (!drafts.has(projectId)) return;
      drafts = new Map(drafts);
      drafts.delete(projectId);
      notify();
    },
    forget() {
      if (drafts.size === 0) return;
      drafts = new Map();
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const stepDrafts = createStepDrafts();

export function useStepDraft(projectId: string): StepDraft {
  return useSyncExternalStore(
    stepDrafts.subscribe,
    () => stepDrafts.get(projectId),
    () => stepDrafts.get(projectId),
  );
}
