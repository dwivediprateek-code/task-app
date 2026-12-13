import { QueryClient } from "@tanstack/react-query";

/** No automatic retries: a failed save is said in words, and Try again is the person's choice. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      networkMode: "always",
      // R-011: a device picks up others' changes when returned to (and at least every 60 seconds
      // while visible, set on the lists and the session below).
      refetchOnWindowFocus: true,
    },
  },
});
