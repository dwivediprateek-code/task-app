import { expect, test } from "./app-test.ts";
import { aFreshEmail, signUpByHand } from "./setup.ts";

test("AC-007.8 a device still open shows sign-in after its account is removed", async ({
  page,
}) => {
  const email = aFreshEmail();
  await signUpByHand(page, email, "correct horse");
  await page.getByLabel("Catch a thought").fill("Gone with the account");
  await page.getByLabel("Catch a thought").press("Enter");
  await expect(page.getByText("Gone with the account")).toBeVisible();

  const removed = await page.evaluate(async (email) => {
    const answer = await fetch("/test/remove-account", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    return answer.status;
  }, email);
  expect(removed).toBe(200);

  await page.getByRole("link", { name: "More" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Gone with the account")).toHaveCount(0);

  // The same email can sign up again and starts empty.
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("fresh after remove");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await page.getByRole("link", { name: /Unsorted/ }).click();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await expect(page.getByText("Gone with the account")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Unsorted (0)" })).toBeVisible();
});
