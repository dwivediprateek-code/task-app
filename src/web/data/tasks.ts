import { z } from "zod";
import { request } from "./request.ts";
import { pageAccountNow } from "./session.ts";

export const thoughtItem = z.object({ id: z.string(), words: z.string(), hasNote: z.boolean() });
export type ThoughtItem = z.infer<typeof thoughtItem>;

const thoughtList = z.array(thoughtItem);
const thoughtDetail = z.object({ id: z.string(), words: z.string(), note: z.string() });
export type ThoughtDetail = z.infer<typeof thoughtDetail>;

function accountHeader(): string | null {
  return pageAccountNow()?.id ?? null;
}

export function listUnsorted(signal?: AbortSignal) {
  return request("/api/tasks?state=unsorted", thoughtList, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

/** AC-001.5 and AC-001.7: the ID is made here, so trying again can't make a second task. */
export function catchThought(thought: { id: string; words: string; note: string }) {
  return request("/api/tasks", thoughtItem, {
    method: "POST",
    body: thought,
    account: accountHeader(),
  });
}

export function getThought(id: string, signal?: AbortSignal) {
  return request(`/api/tasks/${encodeURIComponent(id)}`, thoughtDetail, {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export const readyItem = z.object({
  id: z.string(),
  words: z.string(),
  placeId: z.string(),
  readySince: z.string(),
});
export type ReadyItem = z.infer<typeof readyItem>;

export function listReady(signal?: AbortSignal) {
  return request("/api/tasks?state=ready", z.array(readyItem), {
    account: accountHeader(),
    ...(signal ? { signal } : {}),
  });
}

export function finishTask(id: string, changeId: string) {
  return request(`/api/tasks/${encodeURIComponent(id)}/done`, z.object({ id: z.string() }), {
    method: "POST",
    body: { changeId },
    account: accountHeader(),
  });
}

export function undoFinish(id: string, changeId: string, undoes: string) {
  return request(`/api/tasks/${encodeURIComponent(id)}/undo-done`, readyItem, {
    method: "POST",
    body: { changeId, undoes },
    account: accountHeader(),
  });
}

export function sortTask(input: { id: string; changeId: string; words: string; placeId: string }) {
  return request(`/api/tasks/${encodeURIComponent(input.id)}/sort`, readyItem, {
    method: "POST",
    body: { changeId: input.changeId, words: input.words, placeId: input.placeId },
    account: accountHeader(),
  });
}

export function undoSortTask(input: { id: string; changeId: string; undoes: string }) {
  return request(
    `/api/tasks/${encodeURIComponent(input.id)}/undo-card`,
    z.object({ id: z.string(), words: z.string() }),
    {
      method: "POST",
      body: { changeId: input.changeId, undoes: input.undoes },
      account: accountHeader(),
    },
  );
}
