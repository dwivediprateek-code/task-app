import { addDays } from "../../src/shared/day.ts";
import { expect, test } from "./app-test.ts";
import {
  accountIdOn,
  addStepByRequest,
  catchByRequest,
  createProjectByRequest,
  fileByRequest,
  placesOn,
  setDates,
  signUpByHand,
  todayOn,
} from "./setup.ts";

test("AC-002.7 places with tasks are columns in the person's order, and empty ones are hidden", async ({
  page,
  expectAccessible,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await signUpByHand(page);
  const places = await placesOn(page);
  const computer = places[0];
  const calls = places[1];
  const home = places[3];
  if (!computer || !calls || !home) throw new Error("the default places are missing");

  await fileByRequest(page, { original: "Computer first", placeId: computer.id });
  await fileByRequest(page, { original: "Computer second", placeId: computer.id });
  await fileByRequest(page, { original: "Call the plumber", placeId: calls.id });
  await fileByRequest(page, { original: "Water the plants", placeId: home.id });

  await page.goto("/ready");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();

  const columns = page.locator(".ready-place");
  await expect(columns).toHaveCount(3);
  await expect(page.locator(".ready-place-heading")).toHaveText([
    /Computer\s*2/,
    /Calls\s*1/,
    /Home\s*1/,
  ]);
  await expect(page.getByText("Errands")).toHaveCount(0);
  await expect(page.getByText("Anywhere")).toHaveCount(0);

  // Within a place, whichever became Ready first is at the top.
  const computerTasks = columns.nth(0).locator(".ready-words");
  await expect(computerTasks).toHaveText(["Computer first", "Computer second"]);

  // Five fit side by side at 1280 pixels, and the box scrolls sideways by keyboard.
  await page.setViewportSize({ width: 1280, height: 800 });
  const boxes = await columns.evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().toJSON()),
  );
  const tops = new Set(boxes.map((box) => Math.round(box.top)));
  expect(tops.size).toBe(1);
  expect(await page.getByLabel("Ready by place").evaluate((element) => element.tabIndex)).toBe(0);

  for (const place of [places[2], places[4]]) {
    if (place) await fileByRequest(page, { original: `In ${place.name}`, placeId: place.id });
  }
  await page.reload();
  await expect(page.locator(".ready-place")).toHaveCount(5);
  const five = await page
    .locator(".ready-place")
    .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
  expect(new Set(five.map((box) => Math.round(box.top))).size).toBe(1);

  // Narrower than five columns, the box scrolls sideways from the keyboard.
  await page.setViewportSize({ width: 720, height: 800 });
  const sideways = page.getByLabel("Ready by place");
  await sideways.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => sideways.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await expectAccessible();
});

test("AC-002.8 a phone stacks places with counts, keeps one open, and remembers it", async ({
  page,
  expectAccessible,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  const places = await placesOn(page);
  const calls = places[1];
  const home = places[3];
  if (!calls || !home) throw new Error("the default places are missing");
  await fileByRequest(page, { original: "Call the plumber", placeId: calls.id });
  await fileByRequest(page, { original: "Water the plants", placeId: home.id });

  await page.goto("/ready");
  const callsButton = page.getByRole("button", { name: /Calls/ });
  const homeButton = page.getByRole("button", { name: /Home/ });
  await expect(callsButton).toBeVisible();
  await expect(homeButton).toBeVisible();

  // Forgotten, so the first place with tasks opens.
  await expect(callsButton).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Call the plumber")).toBeVisible();
  await expect(page.getByText("Water the plants")).toHaveCount(0);

  await homeButton.click();
  await expect(homeButton).toHaveAttribute("aria-expanded", "true");
  await expect(callsButton).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Water the plants")).toBeVisible();
  await expect(page.getByText("Call the plumber")).toHaveCount(0);
  await expectAccessible();

  await page.reload();
  await expect(page.getByRole("button", { name: /Home/ })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Water the plants")).toBeVisible();

  // A remembered place with nothing in it falls back to the first, without forgetting it.
  const accountId = await page.evaluate(async () => {
    const session = (await fetch("/api/session").then((answer) => answer.json())) as {
      account: { id: string };
    };
    return session.account.id;
  });
  const errands = places[2];
  if (!errands) throw new Error("the default places are missing");
  await page.evaluate(
    ({ accountId, placeId }) =>
      localStorage.setItem("taskapp-open-place", JSON.stringify({ [accountId]: placeId })),
    { accountId, placeId: errands.id },
  );
  await page.reload();
  await expect(page.getByRole("button", { name: /Calls/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  await page.evaluate(() => localStorage.removeItem("taskapp-open-place"));
  await page.reload();
  await expect(page.getByRole("button", { name: /Calls/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
});

test("AC-011.4 on a phone the place cards keep a 16 pixel margin from the screen's edges", async ({
  page,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("phone")) return;
  await signUpByHand(page);
  const places = await placesOn(page);
  for (const place of places.slice(0, 5)) {
    await fileByRequest(page, { original: `In ${place.name}`, placeId: place.id });
  }
  await page.goto("/ready");
  const bands = page.locator(".ready-band");
  await expect(bands).toHaveCount(5);
  const width = page.viewportSize()?.width ?? 0;
  for (const band of await bands.all()) {
    const box = await band.boundingBox();
    expect(Math.round(box?.x ?? 0)).toBe(16);
    expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe(width - 16);
  }
});

test("AC-011.4 five places fit side by side at 1280 beside the menu, and a sixth scrolls", async ({
  page,
}, testInfo) => {
  if (!testInfo.project.name.startsWith("desktop")) return;
  await page.setViewportSize({ width: 1280, height: 800 });
  await signUpByHand(page);
  const places = await placesOn(page);
  for (const place of places.slice(0, 5)) {
    await fileByRequest(page, { original: `In ${place.name}`, placeId: place.id });
  }
  await page.goto("/ready");
  const columns = page.locator(".ready-place");
  await expect(columns).toHaveCount(5);

  const menu = await page.getByRole("navigation", { name: "Main" }).boundingBox();
  const scroller = page.getByLabel("Ready by place");
  const outer = await scroller.boundingBox();
  expect(outer?.x).toBeGreaterThanOrEqual((menu?.x ?? 0) + (menu?.width ?? 0));
  const boxes = await columns.evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().toJSON()),
  );
  expect(new Set(boxes.map((box) => Math.round(box.top))).size).toBe(1);
  expect(boxes[0].left).toBeGreaterThanOrEqual(outer?.x ?? 0);
  expect(boxes[4].right).toBeLessThanOrEqual((outer?.x ?? 0) + (outer?.width ?? 0) + 0.5);
  expect(await scroller.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

  // A sixth place doesn't squeeze the others: the row scrolls sideways, from the keyboard too.
  const accountId = await accountIdOn(page);
  const sixth = await page.evaluate(async (accountId) => {
    const answer = await fetch("/api/places", {
      method: "POST",
      headers: { "content-type": "application/json", "taskapp-account": accountId },
      body: JSON.stringify({ id: crypto.randomUUID(), name: "Garden", colour: "pink" }),
    });
    if (!answer.ok) throw new Error(`adding a place answered ${answer.status}`);
    return ((await answer.json()) as { id: string }).id;
  }, accountId);
  await fileByRequest(page, { original: "In the garden", placeId: sixth });
  await page.reload();
  await expect(columns).toHaveCount(6);
  expect(Math.round((await columns.first().boundingBox())?.width ?? 0)).toBe(
    Math.round(boxes[0].width),
  );
  await scroller.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test("AC-002.10 nothing ready shows the most useful next move, and a failed load offers Try again", async ({
  page,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await page.goto("/ready");
  await expect(page.getByText("Nothing is ready")).toBeVisible();
  await expect(page.getByText("Add whatever is on your mind")).toBeVisible();
  await expect(page.getByRole("link", { name: "Catch a thought" })).toBeVisible();
  await expectAccessible();

  await page.goto("/unsorted");
  await catchByRequest(page, "Something to sort");
  await page.goto("/ready");
  await expect(page.getByText("Nothing is ready")).toBeVisible();
  await expect(page.getByRole("link", { name: "Start sorting" })).toBeVisible();
});

test("AC-002.10 with nothing loaded, a failed load says so and offers Try again", async ({
  page,
}) => {
  await signUpByHand(page);
  const accountId = await accountIdOn(page);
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
              if (copy.key === JSON.stringify(["tasks", "ready", id])) {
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
  await page.route("**/api/tasks?state=ready", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      headers: { "taskapp-version": "test" },
      body: JSON.stringify({ code: "bad_request" }),
    }),
  );
  await page.goto("/ready");
  await expect(page.getByText("Couldn't load what's ready.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.unroute("**/api/tasks?state=ready");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Nothing is ready")).toBeVisible();
});

test("AC-002.11 Ready comes first, and an opened link is kept", async ({ page }) => {
  await signUpByHand(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await expect(page.getByText("Nothing is ready")).toBeVisible();

  await page.goto("/unsorted");
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
});

test("AC-002.11 another device's new thought appears within 60 seconds without moving focus", async ({
  page,
}) => {
  await signUpByHand(page);
  await page.clock.install();
  await page.goto("/ready");
  await expect(page.getByText("Nothing is ready")).toBeVisible();
  const box = page.getByLabel("Catch a thought");
  await box.fill("Half typed, still here");

  const other = await page.context().newPage();
  await other.goto("/unsorted");
  const places = await placesOn(other);
  const computer = places[0];
  if (!computer) throw new Error("the default places are missing");
  await fileByRequest(other, { original: "From the other device", placeId: computer.id });
  await other.close();

  await page.clock.fastForward(61_000);
  await expect(page.getByText("From the other device")).toBeVisible();
  await expect(box).toHaveValue("Half typed, still here");
  await expect(box).toBeFocused();
});

test("AC-011.4 a due or overdue date is a small ink tag, on the project's line where it fits", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.startsWith("desktop")) {
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  await signUpByHand(page);
  const [place] = await placesOn(page);
  if (!place) throw new Error("the default places are missing");
  const project = await createProjectByRequest(page, "Trip");
  const today = await todayOn(page);
  const due = await addStepByRequest(page, project.id, "Renew the passport", place.id);
  await setDates(page, due.id, { dueOn: today });
  const late = await addStepByRequest(page, project.id, "Book the hotel", place.id);
  await setDates(page, late.id, { dueOn: addDays(today, -3) });
  await page.goto("/ready");

  const row = (id: string) => page.locator(`[data-ready-task="${id}"]`);
  for (const task of [due, late]) {
    const tag = row(task.id).locator(".date-words");
    await expect(tag).toHaveCSS("background-color", "rgb(27, 41, 56)");
    await expect(tag).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(tag).toHaveCSS("border-radius", "6px");
    const name = row(task.id).locator(".ready-project");
    await expect(name).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(name).toHaveCSS("color", "rgb(27, 41, 56)");
  }
  // D-132: the app's own words stay, so colour isn't the only signal.
  await expect(row(due.id).locator(".date-words")).toHaveText("due today");
  await expect(row(late.id).locator(".date-words")).toContainText("overdue");

  const name = await row(due.id).locator(".ready-project").boundingBox();
  const tag = await row(due.id).locator(".date-words").boundingBox();
  if (!name || !tag) throw new Error("the project or the tag isn't drawn");
  expect(Math.abs(name.y + name.height / 2 - (tag.y + tag.height / 2))).toBeLessThan(2);
  expect(tag.x).toBeGreaterThan(name.x + name.width);
});
