import { useQuery } from "@tanstack/react-query";
import { listReady } from "./tasks.ts";

/** AC-002.7: everything Ready, in the order it became Ready. */
export function useReady(accountId: string) {
  return useQuery({
    queryKey: ["tasks", "ready", accountId],
    queryFn: async ({ signal }) => {
      const answer = await listReady(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
