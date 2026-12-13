import { uuidv7 } from "uuidv7";
import { expect, test } from "./app-test.ts";
import { aFreshEmail, catchByRequest, moveByRequest, placesOn, signUpByHand } from "./setup.ts";

async function signUpHeretheDeviceWay(
  page: import("@playwright/test").Page,
  use: (control: import("@playwright/test").Locator) => Promise<void>,
  email: string,
) {
  await page.goto("/sign-up");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await use(page.getByRole("button", { name: "Create account" }));
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  await use(page.getByRole("link", { name: /Unsorted/ }));
  await expect(page.getByRole("heading", { name: "Unsorted" })).toBeVisible();
}

test("AC-001.5 and AC-001.9 the whole journey, on the device's own terms", async ({
  page,
  use,
  hasTouch,
  expectAccessible,
}) => {
  const email = aFreshEmail();
  await signUpHeretheDeviceWay(page, use, email);
  await expectAccessible();

  // A thought with a note, added the way this device does it.
  const box = page.getByLabel("Catch a thought");
  await box.fill("Call the plumber\nabout the kitchen leak");
  if (hasTouch) await page.getByRole("button", { name: "Add" }).tap();
  else await box.press("Enter");
  await expect(page.getByText("Call the plumber")).toBeVisible();
  await expect(page.getByRole("link", { name: "Unsorted (1)" })).toBeVisible();

  await use(page.getByText("Note", { exact: true }));
  await expect(page.getByText("about the kitchen leak")).toBeVisible();

  // Sort it, tick it and undo the tick, the way this device does it.
  await use(page.getByRole("link", { name: "Start sorting" }));
  await use(page.getByRole("radio", { name: "Calls" }));
  await use(page.getByRole("button", { name: "File it" }));
  await expect(page.getByText("All sorted")).toBeVisible();
  await use(page.getByRole("link", { name: "Go to Ready" }));
  await expect(page.getByRole("heading", { name: "Ready" })).toBeVisible();
  const tickSaved = page.waitForResponse((response) =>
    /\/done$/.test(new URL(response.url()).pathname),
  );
  await use(page.getByRole("checkbox", { name: "Tick Call the plumber" }));
  await tickSaved;
  await use(page.getByRole("button", { name: "Undo" }));
  await expect(page.getByRole("checkbox", { name: "Tick Call the plumber" })).toBeVisible();
  await use(page.getByRole("link", { name: /Unsorted/ }));

  await use(page.getByRole("link", { name: "Settings" }));
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  const toggle = page.getByRole("checkbox", { name: "Keyboard shortcuts on this device" });
  await expect(toggle).toBeChecked();
  const flipSwitch = async () => {
    if (hasTouch) {
      await toggle.tap();
      return;
    }
    // A checkbox is switched with Space, not Enter, on a keyboard.
    await toggle.focus();
    await page.keyboard.press("Space");
  };
  await flipSwitch();
  await expect(toggle).not.toBeChecked();
  await flipSwitch();
  await expectAccessible();

  // Out, then back in, and the thought is still there.
  await use(page.getByRole("button", { name: "Sign out" }));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  // Sign-in shows in place, so Settings comes back first (AC-001.11).
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await use(page.getByRole("button", { name: "Sign in" }));
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await use(page.getByRole("link", { name: "Ready" }));
  await expect(page.getByText("Call the plumber")).toBeVisible();
});

test("AC-001.9 the same journey with a mouse apart from typing", async ({ page, hasTouch }) => {
  // The mouse belongs to the desktop; a phone's taps are covered above.
  if (hasTouch) return;

  await signUpByHand(page);
  const box = page.getByLabel("Catch a thought");
  await box.fill("Buy milk");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Buy milk")).toBeVisible();

  await page.getByRole("link", { name: "Start sorting" }).click();
  await page.getByRole("radio", { name: "Errands" }).click();
  await page.getByRole("button", { name: "File it" }).click();
  await expect(page.getByText("All sorted")).toBeVisible();
  await page.getByRole("link", { name: "Go to Ready" }).click();
  const tickSaved = page.waitForResponse((response) =>
    /\/done$/.test(new URL(response.url()).pathname),
  );
  await page.getByRole("checkbox", { name: "Tick Buy milk" }).click();
  await tickSaved;
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("checkbox", { name: "Tick Buy milk" })).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("AC-001.5 with 2,000 thoughts the list shows and the box still clears at once", async ({
  page,
}, testInfo) => {
  // The extra N-006 browsers are covered by the other tests; this is the phone and desktop size test.
  if (testInfo.project.name !== "phone" && testInfo.project.name !== "desktop") return;
  test.setTimeout(180_000);

  await signUpByHand(page);
  const ids = Array.from({ length: 2000 }, () => uuidv7());
  await page.evaluate(async (ids) => {
    const session = (await fetch("/api/session").then((answer) => answer.json())) as {
      account: { id: string };
    };
    const headers = { "content-type": "application/json", "taskapp-account": session.account.id };
    for (let at = 0; at < ids.length; at += 40) {
      await Promise.all(
        ids.slice(at, at + 40).map((id, index) =>
          fetch("/api/tasks", {
            method: "POST",
            headers,
            body: JSON.stringify({ id, words: `Thought ${at + index + 1}`, note: "" }),
          }),
        ),
      );
    }
  }, ids);

  const started = Date.now();
  await page.reload();
  await expect(page.getByRole("link", { name: "Unsorted (2000)" })).toBeVisible({
    timeout: 20_000,
  });
  const shownIn = Date.now() - started;
  testInfo.annotations.push({ type: "2,000 thoughts shown in", description: `${shownIn} ms` });

  const box = page.getByLabel("Catch a thought");
  await box.fill("Still quick with 2,000");
  const caughtIn = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const input = document.getElementById("catch-a-thought");
        const at = performance.now();
        input?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
        );
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - at)));
      }),
  );
  // N-001's 200 ms is for the owner's phone. GitHub's shared runner is slower, so it gets a wider bound.
  const onCi = Boolean((globalThis as { process?: { env?: { CI?: string } } }).process?.env?.CI);
  expect(caughtIn).toBeLessThan(onCi ? 400 : 200);
  await expect(box).toHaveValue("");
  await expect(page.getByRole("link", { name: "Unsorted (2001)" })).toBeVisible();
});

test("AC-002.10 with 2,000 Ready tasks in one place, the columns still show", async ({
  page,
}, testInfo) => {
  if (testInfo.project.name !== "phone" && testInfo.project.name !== "desktop") return;
  test.setTimeout(180_000);

  await signUpByHand(page);
  const places = await placesOn(page);
  const computer = places[0];
  if (!computer) throw new Error("the default places are missing");
  const ids = Array.from({ length: 2000 }, () => uuidv7());
  const changeIds = ids.map(() => uuidv7());
  // The requests go through the test context, not the page, so 2,000 in a row never look like
  // a cross-site fetch to the browser.
  const session = (await (await page.request.get("/api/session")).json()) as {
    account: { id: string };
  };
  const headers = {
    origin: "https://127.0.0.1:4330",
    "taskapp-account": session.account.id,
  };
  for (let at = 0; at < ids.length; at += 40) {
    await Promise.all(
      ids.slice(at, at + 40).map(async (id, index) => {
        const words = `Ready thought ${at + index + 1}`;
        const caught = await page.request.post("/api/tasks", {
          headers,
          data: { id, words, note: "" },
        });
        if (!caught.ok()) throw new Error(`catching answered ${caught.status()}`);
        const sorted = await page.request.post(`/api/tasks/${id}/sort`, {
          headers,
          data: { changeId: changeIds[at + index], words, placeId: computer.id },
        });
        if (!sorted.ok()) throw new Error(`sorting answered ${sorted.status()}`);
      }),
    );
  }

  const started = Date.now();
  await page.goto("/ready");
  await expect(page.locator("[data-ready-task]")).toHaveCount(2000, { timeout: 30_000 });
  const shownIn = Date.now() - started;
  testInfo.annotations.push({ type: "2,000 Ready shown in", description: `${shownIn} ms` });
  const heading =
    testInfo.project.name === "phone"
      ? page.locator(".ready-band-button")
      : page.locator(".ready-place-heading");
  await expect(heading).toHaveText(/Computer\s*2000/);
});

test("AC-003.1 to AC-003.8 hand over, keep, finish, edit, reopen and restore", async ({
  page,
  use,
  expectAccessible,
}, testInfo) => {
  await signUpByHand(page);
  const places = await placesOn(page);
  const computer = places[0];
  const errands = places[2];
  const home = places[3];
  if (!computer || !errands || !home) throw new Error("the default places are missing");

  const withSomeone = await catchByRequest(page, "Ask the landlord");
  await moveByRequest(page, withSomeone, "with_others", { withWhom: "Sam" });
  const forLater = await catchByRequest(page, "Read the manual");
  await moveByRequest(page, forLater, "later");
  const finished = await catchByRequest(page, "Post the form");
  await moveByRequest(page, finished, "done", { placeId: computer.id });
  const thrown = await catchByRequest(page, "Old receipt");
  await moveByRequest(page, thrown, "trashed");

  await page.goto("/more");
  await expect(page.getByRole("link", { name: "With others 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Later 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Done 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Trash 1" })).toBeVisible();

  await use(page.getByRole("link", { name: /With others/ }));
  await use(
    page
      .locator("[data-list-task]")
      .filter({ hasText: "Ask the landlord" })
      .getByRole("button", { name: "Done" }),
  );
  await expect(page.getByText("Ask the landlord")).toHaveCount(0);

  await page.goto("/later");
  await page.getByRole("link", { name: "Read the manual" }).click();
  await expect(page.getByRole("heading", { name: "Read the manual" })).toBeVisible();
  await page.getByLabel("First step").fill("Read the manual twice");
  await page.getByLabel("Note").fill("Chapter 3 https://example.com/manual");
  await use(page.getByRole("button", { name: "Save changes" }));
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await use(page.getByRole("button", { name: "Close" }));
  await expect(page.locator(".task-panel")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Later", level: 1 })).toBeVisible();

  // A mouse click here, so a row that re-renders after Close cannot take the keypress.
  await page
    .locator("[data-list-task]")
    .filter({ hasText: "Read the manual twice" })
    .getByRole("button", { name: "Make ready" })
    .click();
  const placeQuestion = page.getByRole("dialog");
  await expect(placeQuestion).toBeVisible();
  await placeQuestion.getByRole("radio", { name: "Errands" }).click({ force: true });
  await expect(page.getByText("Read the manual twice")).toHaveCount(0, { timeout: 15_000 });

  await page.goto("/done");
  await use(
    page
      .locator("[data-list-task]")
      .filter({ hasText: "Post the form" })
      .getByRole("button", { name: "Reopen" }),
  );
  await expect(page.locator("[data-list-task]").filter({ hasText: "Post the form" })).toHaveCount(
    0,
  );

  await page.goto("/trash");
  await use(
    page
      .locator("[data-list-task]")
      .filter({ hasText: "Old receipt" })
      .getByRole("button", { name: "Restore" }),
  );
  await expect(page.locator("[data-list-task]").filter({ hasText: "Old receipt" })).toHaveCount(0);

  await page.goto("/unsorted");
  await expect(page.getByText("Old receipt")).toBeVisible();
  await page.goto("/ready");
  if (testInfo.project.name.startsWith("phone")) {
    await expect(page.getByRole("button", { name: /Computer/ })).toHaveText(/Computer\s*1/);
    await expect(page.getByRole("button", { name: /Errands/ })).toHaveText(/Errands\s*1/);
    await expect(page.getByText("Post the form")).toBeVisible();
    await use(page.getByRole("button", { name: /Errands/ }));
  } else {
    await expect(page.getByText("Post the form")).toBeVisible();
  }
  await expect(page.getByText("Read the manual twice")).toBeVisible();
  await expectAccessible();
});
