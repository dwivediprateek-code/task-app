import { useSyncExternalStore } from "react";

/**
 * AC-004.2 and AC-006.5: what is half-typed in a project's "Add a step" box, kept while its page
 * or the reset's step 3 is open. Both sides are kept, so switching between Me and Someone else
 * never loses either.
 */
export type StepWho = "me" | "someone";
export type StepDraft = { words: string; placeId: string | null; withWhom: string; who: StepWho };

const empty: StepDraft = { words: "", placeId: null, withWhom: "", who: "me" };

/** The step as it will be sent: a place when it is mine, a name when it is someone else's. */
export function sendableStep(draft: StepDraft): {
  words: string;
  placeId?: string;
  withWhom?: string;
} {
  if (draft.who === "someone") return { words: draft.words, withWhom: draft.withWhom };
  return {
    words: draft.words,
    ...(draft.placeId === null ? {} : { placeId: draft.placeId }),
  };
}

export type StepDrafts = {
  get: (projectId: string) => StepDraft;
  setWords: (projectId: string, words: string) => void;
  setPlace: (projectId: string, placeId: string | null) => void;
  setWho: (projectId: string, who: StepWho) => void;
  setWithWhom: (projectId: string, withWhom: string) => void;
  /** A saved step clears its own box, ready for the next one. */
  clear: (projectId: string) => void;
  forget: () => void;
  /** AC-010.10: a half-typed step counts as unsaved in this tab. */
  hasChanges: () => boolean;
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
    setWho(projectId, who) {
      change(projectId, { who });
    },
    setWithWhom(projectId, withWhom) {
      change(projectId, { withWhom });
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
    hasChanges() {
      for (const draft of drafts.values()) {
        if (
          draft.words.trim() !== "" ||
          draft.placeId !== null ||
          draft.withWhom.trim() !== "" ||
          draft.who !== "me"
        ) {
          return true;
        }
      }
      return false;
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
