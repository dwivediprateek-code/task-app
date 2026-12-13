import { pageAccountNow } from "../data/session.ts";
import { catchThought, type ThoughtItem } from "../data/tasks.ts";
import { createUnsavedThoughts } from "../data/unsaved-thoughts.ts";
import { queryClient } from "./query-client.ts";

function listKey(accountId: string) {
  return ["tasks", "unsorted", accountId] as const;
}

/**
 * The one queue for this tab. A save adds the thought to the list the moment the server has it,
 * and cancels a list request that started before, so it can't show the thought twice
 * (design, "No doubles on screen").
 */
export const unsaved = createUnsavedThoughts({
  now: () => new Date(),
  async send(thought) {
    const answer = await catchThought(thought);
    if (answer.ok) return "saved";
    if (answer.status === 401) {
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      return "signed-out";
    }
    if (answer.status === 409) {
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      return "other-account";
    }
    return "not-saved";
  },
  onSaved(thought) {
    const accountId = pageAccountNow()?.id;
    if (!accountId) return;
    const key = listKey(accountId);
    const loaded = queryClient.getQueryData<ThoughtItem[]>(key);
    void queryClient.cancelQueries({ queryKey: key });
    if (!loaded) {
      // Nothing is loaded yet, so ask again now that the server has it.
      void queryClient.invalidateQueries({ queryKey: key });
      return;
    }
    queryClient.setQueryData<ThoughtItem[]>(key, (list) => {
      if (!list) return list;
      const item: ThoughtItem = {
        id: thought.id,
        words: thought.words,
        hasNote: thought.note !== "",
      };
      return [item, ...list.filter((queued) => queued.id !== item.id)];
    });
  },
});
