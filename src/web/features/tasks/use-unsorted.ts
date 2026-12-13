import { useQuery } from "@tanstack/react-query";
import { listUnsorted } from "../../data/tasks.ts";

/** AC-001.5: the newest received first, straight from the server. */
export function useUnsorted(accountId: string) {
  return useQuery({
    queryKey: ["tasks", "unsorted", accountId],
    queryFn: async ({ signal }) => {
      const answer = await listUnsorted(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    // AC-001.8: at least every 60 seconds while visible, and never in the background.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
