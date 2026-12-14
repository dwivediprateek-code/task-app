import { useQuery } from "@tanstack/react-query";
import { listProjects } from "./projects.ts";

/** The active projects, under the key every refresh of a change uses. */
export function projectsKey(accountId: string) {
  return ["projects", accountId] as const;
}

export async function fetchProjects({ signal }: { signal?: AbortSignal } = {}) {
  const answer = await listProjects(signal);
  if (!answer.ok) throw new Error(answer.code);
  return answer.data;
}

/** AC-004.1 and AC-004.5: the active projects, refreshed like every other list. */
export function useProjects(accountId: string) {
  return useQuery({
    queryKey: projectsKey(accountId),
    queryFn: fetchProjects,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
