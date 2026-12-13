import { useQuery } from "@tanstack/react-query";
import { getCounts } from "./tasks.ts";

/** AC-003.9: the four counts, with the same cut-offs as the lists. */
export function useCounts(accountId: string) {
  return useQuery({
    queryKey: ["tasks", "counts", accountId],
    queryFn: async ({ signal }) => {
      const answer = await getCounts(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
