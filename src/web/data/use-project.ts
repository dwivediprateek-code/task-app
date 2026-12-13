import { useQuery } from "@tanstack/react-query";
import { getProject } from "./projects.ts";

/** AC-004.3: one project with its own tasks, refreshed while its page is open. */
export function useProject(accountId: string, id: string) {
  return useQuery({
    queryKey: ["project", accountId, id],
    queryFn: async ({ signal }) => {
      const answer = await getProject(id, signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    enabled: id !== "",
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
