import { useQuery } from "@tanstack/react-query";
import { getResetSummary, getResetView } from "./resets.ts";

export function resetViewKey(accountId: string) {
  return ["resets", accountId, "view"] as const;
}

export function resetSummaryKey(accountId: string) {
  return ["resets", accountId, "summary"] as const;
}

/** AC-006.1: the reset's whole view, refreshed like the lists while the screen is visible. */
export function useResetView(accountId: string) {
  return useQuery({
    queryKey: resetViewKey(accountId),
    queryFn: async ({ signal }) => {
      const answer = await getResetView(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

/** AC-006.9 and AC-006.10: the reminder line and the measure, refreshed the same way. */
export function useResetSummary(accountId: string) {
  return useQuery({
    queryKey: resetSummaryKey(accountId),
    queryFn: async ({ signal }) => {
      const answer = await getResetSummary(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
