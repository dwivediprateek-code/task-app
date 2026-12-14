import type { QueryClient } from "@tanstack/react-query";

/**
 * Every change to a task or project refreshes the same four things, so no screen shows an answer
 * that started before the save. Cancelling first is what keeps an older list from winning.
 */
export async function refreshAfterChange(client: QueryClient, accountId: string): Promise<void> {
  await client.cancelQueries({ queryKey: ["tasks"] });
  await client.cancelQueries({ queryKey: ["task", accountId] });
  await client.cancelQueries({ queryKey: ["projects", accountId] });
  await client.cancelQueries({ queryKey: ["project", accountId] });

  await Promise.all([
    client.invalidateQueries({ queryKey: ["tasks"] }),
    client.invalidateQueries({ queryKey: ["task", accountId] }),
    client.invalidateQueries({ queryKey: ["projects", accountId] }),
    client.invalidateQueries({ queryKey: ["project", accountId] }),
  ]);
}
