import { QueryClient } from "@tanstack/react-query";

/** No automatic retries: a failed save is said in words, and Try again is the person's choice. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, networkMode: "always" },
  },
});
