import { describe, expect, test, vi } from "vitest";
import type { ProjectSummary } from "./projects.ts";
import type { ReadyItem } from "./tasks.ts";
import { createWhatsNext } from "./whats-next.ts";

function taskOf(projectId: string | null): ReadyItem {
  return {
    id: `task-${projectId ?? "none"}`,
    words: "A task",
    placeId: "place",
    readySince: "2026-12-13T09:00:00.000Z",
    projectId,
    projectName: projectId,
    dueOn: null,
    bringBackOn: null,
  };
}

function projectOf(
  id: string,
  name: string,
  counts: { ready?: number; withOthers?: number; comingBack?: number } = {},
): ProjectSummary {
  return {
    id,
    name,
    ready: counts.ready ?? 0,
    withOthers: counts.withOthers ?? 0,
    comingBack: counts.comingBack ?? 0,
    lastChangeId: "change",
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function storeOf(loadProjects: () => Promise<readonly ProjectSummary[] | null>) {
  const load = vi.fn(loadProjects);
  const store = createWhatsNext({ loadProjects: load });
  store.start("account-a");
  return { store, load };
}

describe("AC-004.6 what to ask about", () => {
  test("a stuck project joins the queue once after its tick settles", async () => {
    const { store, load } = storeOf(async () => [projectOf("garden", "Garden fence")]);
    await store.settled(taskOf("garden"), false);
    expect(store.getSnapshot().queue).toEqual([{ id: "garden", name: "Garden fence" }]);
    await store.settled(taskOf("garden"), false);
    expect(store.getSnapshot().queue).toHaveLength(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  test("a project with a ready or handed-over task is already moving, so it isn't asked about", async () => {
    const ready = storeOf(async () => [projectOf("garden", "Garden fence", { ready: 1 })]);
    await ready.store.settled(taskOf("garden"), false);
    expect(ready.store.getSnapshot().queue).toEqual([]);

    const withOthers = storeOf(async () => [
      projectOf("garden", "Garden fence", { withOthers: 1 }),
    ]);
    await withOthers.store.settled(taskOf("garden"), false);
    expect(withOthers.store.getSnapshot().queue).toEqual([]);
  });

  test("another ticked task of the same project holds the question back", async () => {
    const { store, load } = storeOf(async () => [projectOf("garden", "Garden fence")]);
    await store.settled(taskOf("garden"), true);
    expect(store.getSnapshot().queue).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });

  test("a task with no project asks nothing, and never loads the list", async () => {
    const { store, load } = storeOf(async () => [projectOf("garden", "Garden fence")]);
    await store.settled(taskOf(null), false);
    expect(store.getSnapshot().queue).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });

  test("when loading the list fails, nothing is asked", async () => {
    const { store } = storeOf(async () => null);
    await store.settled(taskOf("garden"), false);
    expect(store.getSnapshot().queue).toEqual([]);
  });

  test("leaving Ready before the list arrives asks nothing", async () => {
    const answer = deferred<readonly ProjectSummary[] | null>();
    const { store } = storeOf(() => answer.promise);
    const settling = store.settled(taskOf("garden"), false);
    store.stop();
    answer.resolve([projectOf("garden", "Garden fence")]);
    await settling;
    expect(store.getSnapshot().queue).toEqual([]);
  });

  test("a project no longer in the list isn't asked about, and leaves the queue", async () => {
    let projects: ProjectSummary[] = [projectOf("garden", "Garden fence")];
    const { store } = storeOf(async () => projects);
    await store.settled(taskOf("garden"), false);
    expect(store.getSnapshot().queue).toHaveLength(1);

    projects = [];
    store.reconcile(projects);
    expect(store.getSnapshot().queue).toEqual([]);
  });
});

describe("AC-004.6 one question at a time", () => {
  test("two stuck projects wait their turn, in the order their ticks settled", async () => {
    const { store } = storeOf(async () => [
      projectOf("garden", "Garden fence"),
      projectOf("trip", "Japan trip"),
    ]);
    await store.settled(taskOf("garden"), false);
    await store.settled(taskOf("trip"), false);
    expect(store.getSnapshot().queue.map((project) => project.name)).toEqual([
      "Garden fence",
      "Japan trip",
    ]);

    store.answer("garden");
    expect(store.getSnapshot().queue.map((project) => project.name)).toEqual(["Japan trip"]);
    store.answer("trip");
    expect(store.getSnapshot().queue).toEqual([]);
  });

  test("answering once keeps that project quiet for the rest of the visit", async () => {
    const { store } = storeOf(async () => [projectOf("garden", "Garden fence")]);
    await store.settled(taskOf("garden"), false);
    store.answer("garden");
    await store.settled(taskOf("garden"), false);
    expect(store.getSnapshot().queue).toEqual([]);
  });

  test("a project that starts moving leaves the queue, and can be asked about again later", async () => {
    let projects: ProjectSummary[] = [projectOf("garden", "Garden fence")];
    const { store } = storeOf(async () => projects);
    await store.settled(taskOf("garden"), false);

    projects = [projectOf("garden", "Garden fence", { ready: 1 })];
    store.reconcile(projects);
    expect(store.getSnapshot().queue).toEqual([]);

    projects = [projectOf("garden", "Garden fence")];
    await store.settled(taskOf("garden"), false);
    expect(store.getSnapshot().queue).toEqual([{ id: "garden", name: "Garden fence" }]);
  });

  test("stopping empties the queue", async () => {
    const { store } = storeOf(async () => [projectOf("garden", "Garden fence")]);
    await store.settled(taskOf("garden"), false);
    store.stop();
    expect(store.getSnapshot().queue).toEqual([]);
  });
});
