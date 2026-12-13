import { useQuery } from "@tanstack/react-query";
import { getTaskDetail } from "./tasks.ts";

/** AC-003.8: the whole task, loaded when its page or panel opens. */
export function useTask(accountId: string, id: string) {
  return useQuery({
    queryKey: ["task", accountId, id],
    queryFn: async ({ signal }) => {
      const answer = await getTaskDetail(id, signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    enabled: id !== "",
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
