import { expect, test } from "./app-test.ts";
import { allowServiceWorkers, cutConnection, waitForWorker } from "./offline.ts";
import { signUpByHand } from "./setup.ts";

allowServiceWorkers();

test("AC-011.1 and AC-011.10 offline, the app opens in the chosen mode and in its own font, and the switch still works", async ({
  page,
  context,
  use,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await signUpByHand(page);
  const theSwitch = page.getByRole("button", { name: "Dark mode" });
  await use(theSwitch);
  await expect(theSwitch).toHaveAttribute("aria-pressed", "true");
  await waitForWorker(page);
  await page.reload();
  await expect(theSwitch).toHaveAttribute("aria-pressed", "true");

  await cutConnection(context);
  await page.reload();
  await expect(theSwitch).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => document.fonts.check('16px "Plus Jakarta Sans"'))).toBe(true);

  await use(theSwitch);
  await page.reload();
  await expect(theSwitch).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
