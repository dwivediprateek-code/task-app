import { type Answer, request } from "./request.ts";
import { pageAccountNow } from "./session.ts";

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
