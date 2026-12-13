import { useQuery } from "@tanstack/react-query";
import { getThought } from "./tasks.ts";

/** The note loads only when it is opened, so a long list stays quick. */
export function useNote(accountId: string, id: string, wanted: boolean) {
  return useQuery({
    queryKey: ["thought", accountId, id],
    queryFn: async ({ signal }) => {
      const answer = await getThought(id, signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    enabled: wanted,
  });
}
