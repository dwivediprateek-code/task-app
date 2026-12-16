import { QueryClient } from "@tanstack/react-query";

/** No automatic retries: a failed save is said in words, and Try again is the person's choice. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      networkMode: "always",
      // AC-010.6: saved copies loaded before the first draw stay until their screen opens.
      gcTime: Number.POSITIVE_INFINITY,
      // R-011: a device picks up others' changes when returned to (and at least every 60 seconds
      // while visible, set on the lists and the session below).
      refetchOnWindowFocus: true,
    },
  },
});

/** Everything listed for the account goes when it is no longer this page's account (AC-001.12). */
export function forgetAccountLists(): void {
  for (const queryKey of [
    ["tasks"],
    ["task"],
    ["places"],
    ["settings"],
    ["projects"],
    ["project"],
    ["resets"],
    ["thought"],
  ]) {
    queryClient.removeQueries({ queryKey });
  }
}
