import { expect, test } from "./app-test.ts";
import { signUpByHand } from "./setup.ts";

async function catchOn(page: import("@playwright/test").Page, words: string) {
  const box = page.getByLabel("Catch a thought");
  await box.fill(words);
  // The fake clock below can jump past the 10-second request timeout, so let the save land first.
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/tasks") &&
      response.ok(),
  );
  await box.press("Enter");
  await saved;
  await expect(page.getByText(words)).toBeVisible();
}

test("AC-001.8 a thought from the other device appears within 60 seconds", async ({ page }) => {
  await page.clock.install();
  await signUpByHand(page);

  // Something half typed waits in this box and must not be lost or moved.
  const box = page.getByLabel("Catch a thought");
  await box.fill("Half typed, not sent");
  await expect(box).toBeFocused();

  const other = await page.context().newPage();
  await other.goto("/unsorted");
  await catchOn(other, "From the other device");
  await other.close();

  await page.clock.runFor(60_000);

  await expect(page.getByText("From the other device")).toBeVisible();
  await expect(box).toHaveValue("Half typed, not sent");
  await expect(box).toBeFocused();
});

test("AC-001.8, AC-010.6 a failed check keeps the list and shows the offline line", async ({
  page,
  context,
}) => {
  await page.clock.install();
  await signUpByHand(page);
  await catchOn(page, "Already loaded");

  await context.route("**/api/**", (route) => route.abort());
  await page.clock.runFor(60_000);

  await expect(page.locator("#offline-line")).toContainText("Offline.");
  await expect(page.getByText("Already loaded")).toBeVisible();

  await context.unroute("**/api/**");
  await page.clock.runFor(60_000);
  await expect(page.locator("#offline-line")).toHaveCount(0);
});

test("AC-001.8 with nothing loaded yet it says so and offers Try again", async ({
  page,
  context,
}) => {
  await signUpByHand(page);
  const accountId = await page.evaluate(async () => {
    const session = (await fetch("/api/session").then((answer) => answer.json())) as {
      account: { id: string };
    };
    return session.account.id;
  });
  await page.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("taskapp");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction("copies", "readwrite");
          const copies = transaction.objectStore("copies");
          const all = copies.getAll();
          all.onsuccess = () => {
            for (const copy of all.result as Array<{ account: string; key: string }>) {
              if (copy.key === JSON.stringify(["tasks", "unsorted", id])) {
                copies.delete([copy.account, copy.key]);
              }
            }
          };
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    accountId,
  );
  await context.route("**/api/**", (route) => route.abort());
  await page.goto("/unsorted");
  await expect(page.getByText("Not saved on this device yet. Connect to open it.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await context.unroute("**/api/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No thoughts yet. Type one above.")).toBeVisible();
});
