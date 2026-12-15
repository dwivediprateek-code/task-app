import { type QueryClient, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { queryClient } from "./query-client.ts";
import { refreshAfterSettingsChange } from "./refresh.ts";
import { type Answer, request } from "./request.ts";
import { pageAccountNow } from "./session.ts";
import { setToday } from "./today.ts";

export const settingsItem = z.object({
  timeZone: z.string(),
  today: z.string(),
  resetDay: z.object({
    day: z.number().int().min(1).max(7),
    change: z
      .object({
        day: z.number().int().min(1).max(7),
        startsOn: z.string(),
        thisWeekEndsOn: z.string(),
      })
      .nullable(),
  }),
});
export type SettingsItem = z.infer<typeof settingsItem>;

function currentAccount(): string | null {
  return pageAccountNow()?.id ?? null;
}

export function getSettings(signal?: AbortSignal) {
  return request("/api/settings", settingsItem, {
    account: currentAccount(),
    ...(signal ? { signal } : {}),
  });
}

export function putTimeZone(timeZone: string) {
  return request("/api/settings/time-zone", settingsItem, {
    method: "PUT",
    body: { timeZone },
    account: currentAccount(),
  });
}

export function putResetDay(day: number) {
  return request("/api/settings/reset-day", settingsItem, {
    method: "PUT",
    body: { day },
    account: currentAccount(),
  });
}

export function useSettings(accountId: string) {
  return useQuery({
    queryKey: ["settings", accountId],
    queryFn: async ({ signal }) => {
      const answer = await getSettings(signal);
      if (!answer.ok) throw new Error(answer.code);
      return answer.data;
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

export function createSettingsChanges({
  accountId,
  client,
  saveZone,
  saveDay,
}: {
  accountId: () => string | null;
  client: QueryClient;
  saveZone: (timeZone: string) => Promise<Answer<SettingsItem>>;
  saveDay: (day: number) => Promise<Answer<SettingsItem>>;
}) {
  async function apply(answer: Answer<SettingsItem>): Promise<Answer<SettingsItem>> {
    if (answer.ok) {
      setToday(answer.data.today);
      const account = accountId();
      if (account) {
        client.setQueryData(["settings", account], answer.data);
        await refreshAfterSettingsChange(client, account);
      }
    }
    return answer;
  }

  return {
    async changeTimeZone(timeZone: string): Promise<Answer<SettingsItem>> {
      return apply(await saveZone(timeZone));
    },
    async changeResetDay(day: number): Promise<Answer<SettingsItem>> {
      return apply(await saveDay(day));
    },
  };
}

export const settingsChanges = createSettingsChanges({
  accountId: currentAccount,
  client: queryClient,
  saveZone: putTimeZone,
  saveDay: putResetDay,
});
