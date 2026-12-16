import { QueryClient } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { createPlaceChanges, type PlaceItem } from "./places.ts";
import type { Answer } from "./request.ts";

const account = "account-1";

function place(id: string, name = "Office", colour: PlaceItem["colour"] = "pink"): PlaceItem {
  return { id, name, colour, isAnywhere: false };
}

test("AC-009.12 retrying a failed add keeps the same ID, and a fresh add after success gets a new ID", async () => {
  const client = new QueryClient();
  let next = 0;
  const makeId = () => `id-${++next}`;
  const seenIds: string[] = [];

  const post = vi
    .fn<
      (input: {
        id: string;
        name: string;
        colour: PlaceItem["colour"];
      }) => Promise<Answer<PlaceItem>>
    >()
    .mockImplementationOnce(async (input) => {
      seenIds.push(input.id);
      return { ok: false, status: 0, code: "unreachable" };
    })
    .mockImplementationOnce(async (input) => {
      seenIds.push(input.id);
      return { ok: false, status: 500, code: "server_error" };
    })
    .mockImplementationOnce(async (input) => {
      seenIds.push(input.id);
      return { ok: true, data: place(input.id, input.name, input.colour) };
    })
    .mockImplementationOnce(async (input) => {
      seenIds.push(input.id);
      return { ok: true, data: place(input.id, input.name, input.colour) };
    });

  const changes = createPlaceChanges({
    accountId: () => account,
    client,
    makeId,
    post,
    patch: vi.fn(),
    recolour: vi.fn(),
    move: vi.fn(),
    count: vi.fn(),
    remove: vi.fn(),
  });

  expect((await changes.add({ name: "Office", colour: "pink" })).ok).toBe(false);
  expect((await changes.add({ name: "Office", colour: "pink" })).ok).toBe(false);
  expect((await changes.add({ name: "Office", colour: "pink" })).ok).toBe(true);
  expect((await changes.add({ name: "Studio", colour: "aqua" })).ok).toBe(true);

  expect(seenIds).toEqual(["id-1", "id-1", "id-1", "id-2"]);
});

test("AC-009.12 pressing add twice at once sends one request", async () => {
  const client = new QueryClient();
  let resolvePost!: (value: Answer<PlaceItem>) => void;
  const post = vi.fn(
    () =>
      new Promise<Answer<PlaceItem>>((resolve) => {
        resolvePost = resolve;
      }),
  );

  const changes = createPlaceChanges({
    accountId: () => account,
    client,
    makeId: () => "id-once",
    post,
    patch: vi.fn(),
    recolour: vi.fn(),
    move: vi.fn(),
    count: vi.fn(),
    remove: vi.fn(),
  });

  const first = changes.add({ name: "Office", colour: "pink" });
  const second = changes.add({ name: "Office", colour: "pink" });
  expect(post).toHaveBeenCalledTimes(1);
  resolvePost({ ok: true, data: place("id-once") });
  const [a, b] = await Promise.all([first, second]);
  expect(a).toEqual(b);
});

test("AC-009.8 place changes refresh places, tasks, task, projects, project and resets", async () => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const changes = createPlaceChanges({
    accountId: () => account,
    client,
    makeId: () => "id-1",
    post: async (input) => ({ ok: true, data: place(input.id) }),
    patch: async (id, name) => ({ ok: true, data: place(id, name) }),
    recolour: async (id, colour) => ({
      ok: true,
      data: { place: place(id, "Office", colour), swappedWith: null },
    }),
    move: async () => ({ ok: true, data: [place("id-1")] }),
    count: async () => ({ ok: true, data: { count: 0 } }),
    remove: async () => ({ ok: true, data: { moved: 0 } }),
  });

  await changes.rename("id-1", "Studio");
  const keys = invalidate.mock.calls.map((call) => call[0]?.queryKey);
  expect(keys).toEqual(
    expect.arrayContaining([
      ["places", account],
      ["tasks"],
      ["task", account],
      ["projects", account],
      ["project", account],
      ["resets", account],
    ]),
  );
});
