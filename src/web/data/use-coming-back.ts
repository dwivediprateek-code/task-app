import { useQuery } from "@tanstack/react-query";
import { listComingBack } from "./tasks.ts";

/** AC-005.5: everything waiting for a day, soonest first. */
export function useComingBack(accountId: string, enabled = true) {
  return useQuery({
    queryKey: ["tasks", "coming_back", accountId],
    enabled,
    queryFn: async ({ signal }) => {
      const answer = await listComingBack(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
