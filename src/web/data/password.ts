import { z } from "zod";
import { type Answer, request } from "./request.ts";
import { type Account, accountSchema, pageAccountNow } from "./session.ts";

const secretKey = "taskapp-password-link";
let memorySecret: string | null = null;

function storeSecret(secret: string): void {
  try {
    window.sessionStorage.setItem(secretKey, secret);
    memorySecret = null;
  } catch {
    memorySecret = secret;
  }
}

function storedSecret(): string | null {
  try {
    const value = window.sessionStorage.getItem(secretKey);
    return value !== null ? value : memorySecret;
  } catch {
    return memorySecret;
  }
}

/**
 * AC-007.5: the reset link's secret arrives after #, which browsers never send. Take it out of
 * the address at once and keep it in this tab's sessionStorage, or in memory if that is refused.
 */
export function takeLinkSecret(): void {
  const hashAt = window.location.href.indexOf("#");
  if (window.location.pathname === "/new-password" && hashAt !== -1) {
    storeSecret(window.location.href.slice(hashAt + 1));
    window.history.replaceState(window.history.state, "", "/new-password");
  }
}

export function linkSecretNow(): string | null {
  return storedSecret();
}

export function forgetLinkSecret(): void {
  try {
    window.sessionStorage.removeItem(secretKey);
  } catch {
    // It was only in memory.
  }
  memorySecret = null;
}

const linkCheckAnswer = z.object({ email: z.string() });
const linkUsedAnswer = z.object({ account: accountSchema });

/** AC-007.1: changes the password and keeps this browser signed in. */
export function changePasswordHere(
  currentPassword: string,
  newPassword: string,
): Promise<Answer<null>> {
  return request("/api/password", null, {
    method: "POST",
    body: { currentPassword, newPassword },
    account: pageAccountNow()?.id ?? null,
  });
}

export function checkLinkSecret(secret: string): Promise<Answer<{ email: string }>> {
  return request("/api/password-links/check", linkCheckAnswer, {
    method: "POST",
    body: { secret },
  });
}

export function savePasswordWithLink(
  secret: string,
  newPassword: string,
): Promise<Answer<{ account: Account }>> {
  return request("/api/password-links/use", linkUsedAnswer, {
    method: "POST",
    body: { secret, newPassword },
  });
}
