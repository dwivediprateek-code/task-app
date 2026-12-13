import { expect, type Page } from "@playwright/test";

export function aFreshEmail(): string {
  return `${globalThis.crypto.randomUUID()}@example.com`;
}

/** Signs up through the screens and waits for Unsorted, so a second browser can use the account. */
export async function signUpByHand(
  page: Page,
  email = aFreshEmail(),
  password = "correct horse",
): Promise<string> {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  return email;
}
