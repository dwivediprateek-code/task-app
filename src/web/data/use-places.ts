import { useQuery } from "@tanstack/react-query";
import { listPlaces } from "./places.ts";

/** The person's places, in their own order, on every screen that shows one. */
export function usePlaces(accountId: string) {
  return useQuery({
    queryKey: ["places", accountId],
    queryFn: async ({ signal }) => {
      const answer = await listPlaces(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
