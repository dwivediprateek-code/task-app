import { expect, test } from "./app-test.ts";
import {
  accountIdOn,
  fileByRequest,
  openSettings,
  placesOn,
  setDates,
  signUpByHand,
} from "./setup.ts";

test("AC-009.9 and AC-009.12 change time zone, today's words change, due date stays, device zone button only when different, failed save retries", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const place = (await placesOn(page))[0];
  if (!place) throw new Error("missing default place");
  const task = await fileByRequest(page, { original: "Renew passport", placeId: place.id });
  await setDates(page, task.id, { dueOn: "2027-06-15" });

  await openSettings(page);
  const select = page.getByLabel("Time zone");
  await expect(select).toBeVisible();
  const deviceZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);

  // Initially signed up with the device's zone -> no "Use this device's zone" button.
  await expect(page.getByRole("button", { name: /Use this device's zone/ })).toHaveCount(0);
  await expectAccessible();

  // Switch to Pacific/Niue (UTC-11).
  await select.selectOption("Pacific/Niue");
  await expect(select).toHaveValue("Pacific/Niue");
  const niueToday = await page.locator(".settings-today").textContent();
  expect(niueToday).toMatch(/^Today is /);

  // Now device zone differs -> button appears (unless test host itself is Pacific/Niue).
  if (deviceZone !== "Pacific/Niue") {
    await expect(
      page.getByRole("button", { name: `Use this device's zone (${deviceZone})` }),
    ).toBeVisible();
  }

  // Failed save keeps the chosen zone, says Not saved, and Try again saves it.
  await page.route("**/api/settings/time-zone", (route) => {
    if (route.request().method() === "PUT") return route.abort();
    return route.continue();
  });
  await select.selectOption("Pacific/Kiritimati");
  await expect(page.getByText("Not saved. Try again.")).toBeVisible();
  await expect(select).toHaveValue("Pacific/Kiritimati");

  await page.unroute("**/api/settings/time-zone");
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByText("Not saved. Try again.")).toHaveCount(0);

  // Pacific/Kiritimati (UTC+14) is 25 hours ahead of Pacific/Niue (UTC-11), so today's words changed.
  await expect(page.locator(".settings-today")).not.toHaveText(niueToday ?? "");
  await expectAccessible();

  // Due date stayed 2027-06-15 (plain date never shifts with time zone).
  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByLabel("Due")).toHaveValue("2027-06-15");

  // Returning to Settings and pressing "Use this device's zone" switches back and hides the button.
  if (deviceZone !== "Pacific/Kiritimati") {
    await openSettings(page);
    await use(page.getByRole("button", { name: `Use this device's zone (${deviceZone})` }));
    await expect(select).toHaveValue(deviceZone);
    await expect(page.getByRole("button", { name: /Use this device's zone/ })).toHaveCount(0);
  }
});

test("AC-009.9 an older name for the device's zone counts as the same zone", async ({
  browser,
}) => {
  // Chrome and Safari can name one zone differently, such as Asia/Calcutta and Asia/Kolkata.
  const context = await browser.newContext({ timezoneId: "Asia/Kolkata" });
  const page = await context.newPage();
  await signUpByHand(page);
  const older = await page.evaluate(() => {
    const here = new Intl.DateTimeFormat("en", { timeZone: "Asia/Kolkata" }).resolvedOptions()
      .timeZone;
    return here === "Asia/Kolkata" ? "Asia/Calcutta" : "Asia/Kolkata";
  });
  const accountId = await accountIdOn(page);
  const saved = await page.evaluate(
    async ({ timeZone, accountId }) =>
      (
        await fetch("/api/settings/time-zone", {
          method: "PUT",
          headers: { "content-type": "application/json", "taskapp-account": accountId },
          body: JSON.stringify({ timeZone }),
        })
      ).ok,
    { timeZone: older, accountId },
  );
  expect(saved).toBe(true);

  await openSettings(page);
  await expect(page.getByRole("button", { name: /Use this device's zone/ })).toHaveCount(0);
  const select = page.getByLabel("Time zone");
  // The account's zone is chosen, under whichever name this browser lists it.
  expect(["Asia/Kolkata", "Asia/Calcutta"]).toContain(await select.inputValue());
  await context.close();
});
