import { useQuery } from "@tanstack/react-query";
import { listProjects } from "./projects.ts";

/** AC-004.1 and AC-004.5: the active projects, refreshed like every other list. */
export function useProjects(accountId: string) {
  return useQuery({
    queryKey: ["projects", accountId],
    queryFn: async ({ signal }) => {
      const answer = await listProjects(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
