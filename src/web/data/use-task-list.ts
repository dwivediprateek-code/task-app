import { useQuery } from "@tanstack/react-query";
import { type ListState, listState } from "./tasks.ts";

/** One of the four other lists, newest or longest waiting first as the server orders it. */
export function useTaskList(accountId: string, state: ListState, enabled = true) {
  return useQuery({
    queryKey: ["tasks", state, accountId],
    enabled,
    queryFn: async ({ signal }) => {
      const answer = await listState(state, signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
