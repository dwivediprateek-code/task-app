import type { QueryClient } from "@tanstack/react-query";
import { uuidv7 } from "uuidv7";
import { z } from "zod";
import { type PlaceColour, placeColours } from "../../shared/places.ts";
import { queryClient } from "./query-client.ts";
import { refreshAfterPlaceChange } from "./refresh.ts";
import { type Answer, request } from "./request.ts";
import { pageAccountNow } from "./session.ts";

export const placeItem = z.object({
  id: z.string(),
  name: z.string(),
  colour: z.enum(placeColours),
  isAnywhere: z.boolean(),
});
export type PlaceItem = z.infer<typeof placeItem>;

const recolourAnswer = z.object({
  place: placeItem,
  swappedWith: z
    .object({ id: z.string(), name: z.string(), colour: z.enum(placeColours) })
    .nullable(),
});
export type RecolourAnswer = z.infer<typeof recolourAnswer>;

const countAnswer = z.object({ count: z.number().int() });
const deleteAnswer = z.object({ moved: z.number().int() });

function currentAccount(): string | null {
  return pageAccountNow()?.id ?? null;
}

export function listPlaces(signal?: AbortSignal) {
  return request("/api/places", z.array(placeItem), {
    account: currentAccount(),
    ...(signal ? { signal } : {}),
  });
}

export function postPlace(input: { id: string; name: string; colour: PlaceColour }) {
  return request("/api/places", placeItem, {
    method: "POST",
    body: input,
    account: currentAccount(),
  });
}

export function patchPlace(id: string, name: string) {
  return request(`/api/places/${id}`, placeItem, {
    method: "PATCH",
    body: { name },
    account: currentAccount(),
  });
}

export function postPlaceColour(id: string, colour: PlaceColour) {
  return request(`/api/places/${id}/colour`, recolourAnswer, {
    method: "POST",
    body: { colour },
    account: currentAccount(),
  });
}

export function postPlacePosition(id: string, position: number) {
  return request(`/api/places/${id}/position`, z.array(placeItem), {
    method: "POST",
    body: { position },
    account: currentAccount(),
  });
}

export function getPlaceTaskCount(id: string) {
  return request(`/api/places/${id}/tasks`, countAnswer, {
    account: currentAccount(),
  });
}

export function deletePlaceRequest(id: string) {
  return request(`/api/places/${id}`, deleteAnswer, {
    method: "DELETE",
    account: currentAccount(),
  });
}

/** A save that failed with no answer or a 5xx keeps the same ID so a retry makes one place. */
function keepForRetry(answer: { ok: boolean; status?: number }): boolean {
  return !answer.ok && (answer.status === 0 || (answer.status ?? 0) >= 500);
}

export type PlaceChanges = {
  add: (input: { name: string; colour: PlaceColour }) => Promise<Answer<PlaceItem>>;
  resetAddId: () => void;
  rename: (id: string, name: string) => Promise<Answer<PlaceItem>>;
  recolour: (id: string, colour: PlaceColour) => Promise<Answer<RecolourAnswer>>;
  move: (id: string, position: number) => Promise<Answer<PlaceItem[]>>;
  countTasks: (id: string) => Promise<Answer<{ count: number }>>;
  remove: (id: string) => Promise<Answer<{ moved: number }>>;
  hasChanges: () => boolean;
  forget: () => void;
};

export function createPlaceChanges({
  accountId,
  client,
  makeId,
  post,
  patch,
  recolour,
  move,
  count,
  remove,
}: {
  accountId: () => string | null;
  client: QueryClient;
  makeId: () => string;
  post: (input: { id: string; name: string; colour: PlaceColour }) => Promise<Answer<PlaceItem>>;
  patch: (id: string, name: string) => Promise<Answer<PlaceItem>>;
  recolour: (id: string, colour: PlaceColour) => Promise<Answer<RecolourAnswer>>;
  move: (id: string, position: number) => Promise<Answer<PlaceItem[]>>;
  count: (id: string) => Promise<Answer<{ count: number }>>;
  remove: (id: string) => Promise<Answer<{ moved: number }>>;
}): PlaceChanges {
  let pendingAddId: string | null = null;
  let runningAdd: Promise<Answer<PlaceItem>> | null = null;

  async function refresh(): Promise<void> {
    const account = accountId();
    if (account) await refreshAfterPlaceChange(client, account);
  }

  return {
    async add(input) {
      if (runningAdd) return runningAdd;
      const id = pendingAddId ?? makeId();
      pendingAddId = id;
      const promise = (async () => {
        const answer = await post({ id, ...input });
        if (answer.ok) {
          pendingAddId = null;
          await refresh();
        } else if (!keepForRetry(answer)) {
          pendingAddId = null;
        }
        return answer;
      })();
      runningAdd = promise;
      try {
        return await promise;
      } finally {
        runningAdd = null;
      }
    },
    resetAddId() {
      pendingAddId = null;
    },
    async rename(id, name) {
      const answer = await patch(id, name);
      if (answer.ok) await refresh();
      return answer;
    },
    async recolour(id, colour) {
      const answer = await recolour(id, colour);
      if (answer.ok) await refresh();
      return answer;
    },
    async move(id, position) {
      const answer = await move(id, position);
      if (answer.ok) {
        const account = accountId();
        if (account) client.setQueryData(["places", account], answer.data);
        await refresh();
      }
      return answer;
    },
    countTasks(id) {
      return count(id);
    },
    async remove(id) {
      const answer = await remove(id);
      if (answer.ok) await refresh();
      return answer;
    },
    hasChanges() {
      return pendingAddId !== null || runningAdd !== null;
    },
    forget() {
      pendingAddId = null;
      runningAdd = null;
    },
  };
}

export const placeChanges = createPlaceChanges({
  accountId: currentAccount,
  client: queryClient,
  makeId: () => uuidv7(),
  post: postPlace,
  patch: patchPlace,
  recolour: postPlaceColour,
  move: postPlacePosition,
  count: getPlaceTaskCount,
  remove: deletePlaceRequest,
});
