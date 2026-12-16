import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { type Answer, request } from "./request.ts";

export const accountSchema = z.object({ id: z.string(), email: z.string() });
export type Account = z.infer<typeof accountSchema>;

const sessionAnswer = z.object({ account: accountSchema.nullable() });
const signedInAnswer = z.object({ account: accountSchema });

/**
 * AC-001.12: a page remembers the account it was opened for, for as long as the tab is open.
 * Tabs share one cookie, so this is what tells the server which account this page means.
 */
let pageAccount: Account | null = null;

export function pageAccountNow(): Account | null {
  return pageAccount;
}

export function forgetPageAccount(): void {
  pageAccount = null;
}

/** AC-010.6: the page account is put back from the saved copy before a screen opens offline. */
export function restorePageAccount(account: Account): void {
  pageAccount = account;
}

export type SessionState =
  | { kind: "checking" }
  | { kind: "unreachable" }
  | { kind: "signed-out" }
  | { kind: "signed-in"; account: Account }
  | { kind: "other-account"; account: Account };

async function fetchSession(): Promise<Account | null> {
  const answer = await request("/api/session", sessionAnswer);
  if (!answer.ok) throw new Error("The server didn't answer");
  if (!pageAccount) pageAccount = answer.data.account;
  return answer.data.account;
}

export function useSession(): {
  state: SessionState;
  tryAgain: () => void;
  checkedAt: number;
} {
  const query = useQuery({
    queryKey: ["session"],
    queryFn: fetchSession,
    retry: false,
    networkMode: "always",
    // AC-001.12: another tab or device signing out is seen within a minute.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  const tryAgain = () => void query.refetch();
  const checkedAt = query.dataUpdatedAt;

  if (query.data !== undefined) {
    const server = query.data;
    if (!server) return { state: { kind: "signed-out" }, tryAgain, checkedAt };
    if (pageAccount && pageAccount.id !== server.id) {
      return { state: { kind: "other-account", account: server }, tryAgain, checkedAt };
    }
    return { state: { kind: "signed-in", account: server }, tryAgain, checkedAt };
  }
  if (query.isError) return { state: { kind: "unreachable" }, tryAgain, checkedAt };
  return { state: { kind: "checking" }, tryAgain, checkedAt };
}

/** A screen that signs someone in makes this page theirs from now on. */
export function useSignedIn(): (account: Account) => void {
  const client = useQueryClient();
  return (account) => {
    // AC-007.5: a check already on its way must not replace the account just signed in to.
    void client.cancelQueries({ queryKey: ["session"] });
    pageAccount = account;
    client.setQueryData<Account | null>(["session"], account);
  };
}

export async function signInHere(
  email: string,
  password: string,
): Promise<Answer<{ account: Account }>> {
  const answer = await request("/api/session", signedInAnswer, {
    method: "POST",
    body: { email, password },
  });
  if (answer.ok) pageAccount = answer.data.account;
  return answer;
}

export async function signUpHere(
  email: string,
  password: string,
  timeZone: string,
): Promise<Answer<{ account: Account }>> {
  const answer = await request("/api/accounts", signedInAnswer, {
    method: "POST",
    body: { email, password, timeZone },
  });
  if (answer.ok) pageAccount = answer.data.account;
  return answer;
}

export function signOutHere(): Promise<Answer<null>> {
  return request("/api/session", null, {
    method: "DELETE",
    account: pageAccountNow()?.id ?? null,
  });
}
