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
  await client.cancelQueries({ queryKey: ["resets", accountId] });

  await Promise.all([
    client.invalidateQueries({ queryKey: ["tasks"] }),
    client.invalidateQueries({ queryKey: ["task", accountId] }),
    client.invalidateQueries({ queryKey: ["projects", accountId] }),
    client.invalidateQueries({ queryKey: ["project", accountId] }),
    client.invalidateQueries({ queryKey: ["resets", accountId] }),
  ]);
}

/**
 * AC-006.13: a reset answer already carries the whole view, so only the summary is made fresh.
 * Refreshing the view here would ask again for what the answer just said.
 */
export async function refreshResetSummary(client: QueryClient, accountId: string): Promise<void> {
  await client.cancelQueries({ queryKey: ["resets", accountId, "summary"] });
  await client.invalidateQueries({ queryKey: ["resets", accountId, "summary"] });
}

/** AC-009.8: a place change refreshes places, Ready, every task list, projects and resets. */
export async function refreshAfterPlaceChange(
  client: QueryClient,
  accountId: string,
): Promise<void> {
  await client.cancelQueries({ queryKey: ["places", accountId] });
  await client.cancelQueries({ queryKey: ["tasks"] });
  await client.cancelQueries({ queryKey: ["task", accountId] });
  await client.cancelQueries({ queryKey: ["projects", accountId] });
  await client.cancelQueries({ queryKey: ["project", accountId] });
  await client.cancelQueries({ queryKey: ["resets", accountId] });

  await Promise.all([
    client.invalidateQueries({ queryKey: ["places", accountId] }),
    client.invalidateQueries({ queryKey: ["tasks"] }),
    client.invalidateQueries({ queryKey: ["task", accountId] }),
    client.invalidateQueries({ queryKey: ["projects", accountId] }),
    client.invalidateQueries({ queryKey: ["project", accountId] }),
    client.invalidateQueries({ queryKey: ["resets", accountId] }),
  ]);
}

/** AC-009.9 and AC-009.10: a time zone or reset day change refreshes every list and reset view. */
export async function refreshAfterSettingsChange(
  client: QueryClient,
  accountId: string,
): Promise<void> {
  await client.cancelQueries({ queryKey: ["settings", accountId] });
  await client.cancelQueries({ queryKey: ["tasks"] });
  await client.cancelQueries({ queryKey: ["task", accountId] });
  await client.cancelQueries({ queryKey: ["projects", accountId] });
  await client.cancelQueries({ queryKey: ["project", accountId] });
  await client.cancelQueries({ queryKey: ["resets", accountId] });

  await Promise.all([
    client.invalidateQueries({ queryKey: ["settings", accountId] }),
    client.invalidateQueries({ queryKey: ["tasks"] }),
    client.invalidateQueries({ queryKey: ["task", accountId] }),
    client.invalidateQueries({ queryKey: ["projects", accountId] }),
    client.invalidateQueries({ queryKey: ["project", accountId] }),
    client.invalidateQueries({ queryKey: ["resets", accountId] }),
  ]);
}
