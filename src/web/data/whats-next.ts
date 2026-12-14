import { useSyncExternalStore } from "react";
import { isStuck } from "../../shared/projects.ts";
import { listProjects, type ProjectSummary } from "./projects.ts";
import type { ReadyItem } from "./tasks.ts";

export type WhatsNextProject = { id: string; name: string };

export type WhatsNextSnapshot = { queue: readonly WhatsNextProject[] };

export type WhatsNext = {
  getSnapshot: () => WhatsNextSnapshot;
  subscribe: (listener: () => void) => () => void;
  /** AC-004.6: Ready is open, so a settle may ask. A fresh visit asks about each project once. */
  start: (accountId: string) => void;
  /** Leaving Ready empties the queue, and an answer still being fetched asks nothing. */
  stop: () => void;
  /** The five seconds ran out. A second ticked task of the same project holds the question. */
  settled: (task: ReadyItem, otherTicked: boolean) => Promise<void>;
  /** The project list is fresher than the queue: anything moving again leaves it. */
  reconcile: (projects: readonly ProjectSummary[] | undefined) => void;
  /** A step added, "Project finished" or "Not now". It leaves quietly for this visit. */
  answer: (id: string) => void;
};

function stuckOnes(projects: readonly ProjectSummary[]): Map<string, ProjectSummary> {
  const stuck = new Map<string, ProjectSummary>();
  for (const project of projects) {
    if (
      isStuck({
        state: "active",
        ready: project.ready,
        withOthers: project.withOthers,
        comingBack: project.comingBack,
      })
    ) {
      stuck.set(project.id, project);
    }
  }
  return stuck;
}

/**
 * AC-004.6: the questions Ready asks after "Undo" goes. The queue is one project at a time, and
 * every rule about when to ask lives here, so it runs without a browser.
 */
export function createWhatsNext({
  loadProjects,
}: {
  loadProjects: (accountId: string) => Promise<readonly ProjectSummary[] | null>;
}): WhatsNext {
  let accountId: string | null = null;
  let visit = 0;
  let queue: WhatsNextProject[] = [];
  /** Projects this visit has asked about, so a repeated settle never asks twice. */
  let asked = new Set<string>();
  let snapshot: WhatsNextSnapshot = { queue: [] };
  const listeners = new Set<() => void>();

  function notify(): void {
    snapshot = { queue: [...queue] };
    for (const listener of listeners) listener();
  }

  /** AC-004.6: a project that is moving again leaves the queue, and may be asked about again. */
  function keepOnlyStuck(projects: readonly ProjectSummary[]): void {
    const stuck = stuckOnes(projects);
    for (const id of asked) {
      if (!stuck.has(id)) asked.delete(id);
    }
    const kept = queue.filter((project) => stuck.has(project.id));
    if (kept.length === queue.length) return;
    queue = kept;
    notify();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start(id) {
      accountId = id;
      visit += 1;
      queue = [];
      asked = new Set();
      notify();
    },
    stop() {
      accountId = null;
      visit += 1;
      if (queue.length === 0) {
        asked = new Set();
        return;
      }
      queue = [];
      asked = new Set();
      notify();
    },
    async settled(task, otherTicked) {
      if (!accountId || !task.projectId) return;
      if (otherTicked) return;
      const id = task.projectId;
      const account = accountId;
      const thisVisit = visit;
      const projects = await loadProjects(account);
      // Loading failed, or the person left Ready while it was loading.
      if (!projects || thisVisit !== visit) return;

      keepOnlyStuck(projects);
      const found = stuckOnes(projects).get(id);
      if (!found || asked.has(id)) return;
      asked.add(id);
      queue = [...queue, { id, name: found.name }];
      notify();
    },
    reconcile(projects) {
      if (!projects) return;
      keepOnlyStuck(projects);
    },
    answer(id) {
      const fewer = queue.filter((project) => project.id !== id);
      if (fewer.length === queue.length) return;
      queue = fewer;
      notify();
    },
  };
}

export const whatsNext = createWhatsNext({
  async loadProjects() {
    // Asked afresh, not from the cache: a list that started before the tick could still call the
    // project stuck, and the refresh a change starts may cancel a query that shares its key.
    const answer = await listProjects();
    return answer.ok ? answer.data : null;
  },
});

export function useWhatsNext(): WhatsNextSnapshot {
  return useSyncExternalStore(whatsNext.subscribe, whatsNext.getSnapshot, whatsNext.getSnapshot);
}
