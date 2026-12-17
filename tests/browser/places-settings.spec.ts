import { expect, test } from "./app-test.ts";
import {
  catchByRequest,
  fileByRequest,
  moveByRequest,
  openSettings,
  placesOn,
  signUpByHand,
} from "./setup.ts";

test("AC-009.1 Settings order, places with colour names, adding, first free colour and 8 limit", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);

  // Exact section order: Places, Weekly reset, Time zone, Account, Keyboard shortcuts, Sign out.
  const headings = await page.locator("section.settings > section > h2").allTextContents();
  expect(headings).toEqual([
    "Places",
    "Weekly reset",
    "Time zone",
    "Account",
    "Add to Home Screen",
    "Keyboard shortcuts",
  ]);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  // Default places in order, each with its colour in words.
  const rows = page.locator(".place-row");
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0)).toContainText("Blue");
  await expect(rows.nth(0)).toContainText("Computer");
  await expect(rows.nth(1)).toContainText("Green");
  await expect(rows.nth(1)).toContainText("Calls");
  await expect(rows.nth(4)).toContainText("Lilac");
  await expect(rows.nth(4)).toContainText("Anywhere");
  await expectAccessible();

  // Add a place: defaults to Pink (first free colour), can change to Aqua before saving.
  await use(page.getByRole("button", { name: "Add a place" }));
  await expect(page.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "true");
  await use(page.getByRole("button", { name: "Aqua" }));
  await expect(page.getByRole("button", { name: "Aqua" })).toHaveAttribute("aria-pressed", "true");
  await expectAccessible();

  await page.getByLabel("Name").fill("  Office  ");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(5)).toContainText("Aqua");
  await expect(rows.nth(5)).toContainText("Office");

  // Add two more to reach 8: next free colour is Pink, then Sand.
  await use(page.getByRole("button", { name: "Add a place" }));
  await expect(page.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Name").fill("Studio");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(rows).toHaveCount(7);

  await use(page.getByRole("button", { name: "Add a place" }));
  await expect(page.getByRole("button", { name: "Sand" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Name").fill("Garden");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(rows).toHaveCount(8);

  // At 8 places, "Add a place" is replaced by "8 places is the most."
  await expect(page.getByRole("button", { name: "Add a place" })).toHaveCount(0);
  await expect(page.getByText("8 places is the most.")).toBeVisible();
  await expectAccessible();
});

test("AC-009.2 and AC-009.12 rename by button and Enter, Escape and Cancel, errors keep text, Ready/Sort/Task follow", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const initialPlaces = await placesOn(page);
  const computer = initialPlaces[0];
  if (!computer) throw new Error("missing Computer place");
  const task = await fileByRequest(page, { original: "Write report", placeId: computer.id });
  await catchByRequest(page, "A loose end");

  await openSettings(page);

  // Open Computer's row.
  await use(page.getByRole("button", { name: "Edit Computer" }));
  const nameBox = page.getByLabel("Name");
  await expectAccessible();

  // Empty name refused beside the box, keeping what was typed.
  await nameBox.fill("   ");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("Give the place a name.")).toBeVisible();
  await expect(nameBox).toHaveValue("   ");

  // Too long (> 20 chars) refused, keeping text.
  const tooLong = "abcdefghijklmnopqrstu";
  await nameBox.fill(tooLong);
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("Use 20 characters or fewer.")).toBeVisible();
  await expect(nameBox).toHaveValue(tooLong);

  // Duplicate name ignoring case refused, keeping text.
  await nameBox.fill("calls");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("You already have a place called Calls.")).toBeVisible();
  await expect(nameBox).toHaveValue("calls");

  // Cancel leaves the name as it was.
  await use(page.getByRole("button", { name: "Cancel" }));
  await expect(page.locator(".place-row").first()).toContainText("Computer");

  // Escape leaves the name as it was.
  await use(page.getByRole("button", { name: "Edit Computer" }));
  await page.getByLabel("Name").fill("Temporary");
  await page.getByLabel("Name").press("Escape");
  await expect(page.locator(".place-row").first()).toContainText("Computer");

  // Rename by Save button, with failed save then Try again (AC-009.12).
  await use(page.getByRole("button", { name: "Edit Computer" }));
  await page.getByLabel("Name").fill("  Laptop  ");
  await page.route(`**/api/places/${computer.id}`, (route) => {
    if (route.request().method() === "PATCH") return route.abort();
    return route.continue();
  });
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByText("Not saved. Try again.")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("  Laptop  ");

  await page.unroute(`**/api/places/${computer.id}`);
  await use(page.getByRole("button", { name: "Try again" }));
  await expect(page.locator(".place-row").first()).toContainText("Laptop");

  // Rename again by pressing Enter.
  await use(page.getByRole("button", { name: "Edit Laptop" }));
  await page.getByLabel("Name").fill("Desk");
  await page.getByLabel("Name").press("Enter");
  await expect(page.locator(".place-row").first()).toContainText("Desk");

  // Ready, Sort card, and Task page show "Desk" and keep the task with it.
  await page.goto("/ready");
  await expect(page.getByText("Desk")).toBeVisible();
  await expect(page.getByText("Write report")).toBeVisible();

  await page.goto(`/tasks/${task.id}`);
  await expect(page.getByRole("radio", { name: "Desk" })).toBeChecked();

  await page.goto("/unsorted");
  await use(page.getByRole("link", { name: "Start sorting" }));
  await expect(page.locator(".place-button", { hasText: "Desk" })).toBeVisible();
});

test("AC-009.3 recolour to a free colour, swap with another place, and each button names its place", async ({
  page,
  use,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);

  await use(page.getByRole("button", { name: "Edit Computer" }));
  await expect(page.getByRole("button", { name: "Blue (Computer)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: "Green (Calls)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pink" })).toBeVisible();
  await expectAccessible();

  // Choose a free colour -> takes it straight away.
  await use(page.getByRole("button", { name: "Pink" }));
  await expect(page.locator(".place-row").nth(0)).toContainText("Pink");
  await expect(page.getByRole("button", { name: "Pink (Computer)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Choose a colour another place has (Green -> Calls) -> swaps and says so.
  await use(page.getByRole("button", { name: "Green (Calls)" }));
  await expect(page.getByText("Calls is now pink.")).toBeVisible();
  await expect(page.locator(".place-row").nth(0)).toContainText("Green");
  await expect(page.locator(".place-row").nth(1)).toContainText("Pink");
  await expectAccessible();
});

test("AC-009.4 Move up and Move down keep focus, hide at ends, and Ready, Sort and number keys follow", async ({
  page,
  use,
  hasTouch,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const initialPlaces = await placesOn(page);
  const computer = initialPlaces[0];
  const errands = initialPlaces[2];
  if (!computer || !errands) throw new Error("missing default places");
  await fileByRequest(page, { original: "Computer task", placeId: computer.id });
  await fileByRequest(page, { original: "Errands task", placeId: errands.id });
  await catchByRequest(page, "Sort me with key 1");
  await openSettings(page);

  // First place has no Move up; last place has no Move down.
  await use(page.getByRole("button", { name: "Edit Computer" }));
  await expect(page.getByRole("button", { name: "Move up" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Move down" })).toBeVisible();
  await expectAccessible();

  await use(page.getByRole("button", { name: "Edit Anywhere" }));
  await expect(page.getByRole("button", { name: "Move down" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Move up" })).toBeVisible();

  // Move Errands (index 2) up to index 1: focus stays on Move up on desktop.
  await use(page.getByRole("button", { name: "Edit Errands" }));
  const moveUp = page.getByRole("button", { name: "Move up" });
  await use(moveUp);
  await expect(page.locator(".place-row").nth(1)).toContainText("Errands");
  if (!hasTouch) {
    await expect(moveUp).toBeFocused();
  }

  // Move Errands up again to index 0 -> first place now.
  await use(moveUp);
  await expect(page.locator(".place-row").nth(0)).toContainText("Errands");
  await expect(page.getByRole("button", { name: "Move up" })).toHaveCount(0);

  // Ready shows Errands first.
  await page.goto("/ready");
  await expect(page.locator(".ready-place-heading, .ready-band-button").first()).toContainText(
    "Errands",
  );

  // Sort card shows Errands first, and pressing key 1 on desktop chooses Errands.
  await page.goto("/unsorted");
  await use(page.getByRole("link", { name: "Start sorting" }));
  await expect(page.locator(".place-button").first()).toContainText("Errands");
  if (!hasTouch) {
    await page.locator("h1").click();
    await page.keyboard.press("1");
    await expect(page.getByRole("radio", { name: "Errands" })).toBeChecked();
  }
});

test("AC-009.4 drag reorder by mouse and touch Pointer Events, Escape, drop outside, scrolling row does not drag, 8 rows fit on phone", async ({
  page,
  hasTouch,
  expectAccessible,
}) => {
  await signUpByHand(page);
  await openSettings(page);

  const rows = page.locator(".place-row");
  await expect(rows).toHaveCount(5);

  // Drag handle has touch-action: none and is skipped by Tab.
  const firstHandle = page.getByRole("button", { name: "Drag to reorder Computer" });
  await expect(firstHandle).toHaveAttribute("tabindex", "-1");
  expect(await firstHandle.evaluate((el) => getComputedStyle(el).touchAction)).toBe("none");

  // Helper to dispatch Pointer Events (touch on phone, mouse on desktop) from one row's handle to a target Y.
  async function pointerDrag(
    handleSelector: string,
    targetX: number,
    targetY: number,
    options: { escape?: boolean } = {},
  ) {
    const pointerType = hasTouch ? "touch" : "mouse";
    const box = await page.locator(handleSelector).boundingBox();
    if (!box) throw new Error(`missing handle ${handleSelector}`);
    const startX = box.x + box.width / 2;
    const startY = box.y + box.height / 2;

    if (!hasTouch) {
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(targetX, targetY, { steps: 6 });
      if (options.escape) {
        await page.keyboard.press("Escape");
        await page.mouse.up();
      } else {
        await page.mouse.up();
      }
      return;
    }

    await page.locator(handleSelector).evaluate(
      (el, args) => {
        const init = (x: number, y: number): PointerEventInit => ({
          pointerId: 42,
          pointerType: args.pointerType,
          isPrimary: true,
          button: 0,
          buttons: 1,
          clientX: x,
          clientY: y,
          bubbles: true,
          cancelable: true,
        });
        el.dispatchEvent(new PointerEvent("pointerdown", init(args.startX, args.startY)));
        window.dispatchEvent(
          new PointerEvent("pointermove", init(args.targetX, (args.startY + args.targetY) / 2)),
        );
        window.dispatchEvent(new PointerEvent("pointermove", init(args.targetX, args.targetY)));
        if (args.escape) {
          window.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
          );
        }
        window.dispatchEvent(
          new PointerEvent("pointerup", { ...init(args.targetX, args.targetY), buttons: 0 }),
        );
      },
      { pointerType, startX, startY, targetX, targetY, escape: Boolean(options.escape) },
    );
  }

  // Drag Calls (row 1) above Computer (row 0) -> Calls becomes position 1 of 5.
  const row0Box = await rows.nth(0).boundingBox();
  if (!row0Box) throw new Error("missing row 0");
  await pointerDrag('button[aria-label="Drag to reorder Calls"]', row0Box.x + 20, row0Box.y + 5);
  await expect(rows.nth(0)).toContainText("Calls");
  await expect(rows.nth(1)).toContainText("Computer");
  await expect(page.getByText("Calls moved to position 1 of 5.")).toBeVisible();

  // Drag with Escape leaves order unchanged.
  const row3Box = await rows.nth(3).boundingBox();
  if (!row3Box) throw new Error("missing row 3");
  await pointerDrag(
    'button[aria-label="Drag to reorder Calls"]',
    row3Box.x + 20,
    row3Box.y + row3Box.height - 5,
    { escape: true },
  );
  await expect(rows.nth(0)).toContainText("Calls");

  // Dropping more than one row's height outside the list (above it, inside the viewport) leaves order unchanged.
  const listBox = await page.locator(".places-list").boundingBox();
  if (!listBox) throw new Error("missing list");
  await pointerDrag(
    'button[aria-label="Drag to reorder Calls"]',
    listBox.x + 20,
    Math.max(2, listBox.y - 120),
  );
  await expect(rows.nth(0)).toContainText("Calls");

  // Touching/dragging on the place name (not the handle) does NOT start a drag.
  const nameBox = await rows.nth(0).locator(".place-row-name").boundingBox();
  if (!nameBox) throw new Error("missing name box");
  await page.mouse.move(nameBox.x + 10, nameBox.y + 10);
  await page.mouse.down();
  await page.mouse.move(nameBox.x + 10, row3Box.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect(rows.nth(0)).toContainText("Calls");

  // Add 3 places so we have 8 rows total, and verify all 8 rows fit within the iPhone 15 viewport height.
  for (const [name, colour] of [
    ["Office", "pink"],
    ["Studio", "aqua"],
    ["Garden", "sand"],
  ] as const) {
    await page.evaluate(
      async ({ name, colour }) => {
        const session = (await fetch("/api/session").then((r) => r.json())) as {
          account: { id: string };
        };
        await fetch("/api/places", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "taskapp-account": session.account.id,
          },
          body: JSON.stringify({ id: crypto.randomUUID(), name, colour }),
        });
      },
      { name, colour },
    );
  }
  await page.reload();
  await expect(rows).toHaveCount(8);
  const fullListBox = await page.locator(".places-list").boundingBox();
  const viewport = page.viewportSize();
  if (!fullListBox || !viewport) throw new Error("missing list or viewport");
  expect(fullListBox.height).toBeLessThanOrEqual(viewport.height);
  await expectAccessible();
});

test("AC-009.5 and AC-009.6 delete asks with counts across all states, Keep it and Escape return focus, Anywhere stays", async ({
  page,
  use,
  hasTouch,
  expectAccessible,
}) => {
  await signUpByHand(page);
  const initialPlaces = await placesOn(page);
  const computer = initialPlaces[0];
  const calls = initialPlaces[1];
  if (!computer || !calls) throw new Error("missing default places");

  // Put tasks at Computer across Ready, Done, Later and Trash (4 total).
  await fileByRequest(page, { original: "Ready at computer", placeId: computer.id });
  const doneTask = await fileByRequest(page, {
    original: "Done at computer",
    placeId: computer.id,
  });
  await moveByRequest(page, doneTask.id, "done");
  const laterTask = await fileByRequest(page, {
    original: "Later at computer",
    placeId: computer.id,
  });
  await moveByRequest(page, laterTask.id, "later");
  const trashedTask = await fileByRequest(page, {
    original: "Trashed at computer",
    placeId: computer.id,
  });
  await moveByRequest(page, trashedTask.id, "trashed");

  await openSettings(page);

  // Anywhere has no rename box or Delete button, says why, and can still move and recolour.
  await use(page.getByRole("button", { name: "Edit Anywhere" }));
  await expect(page.getByText("Anywhere can't be renamed or deleted.")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await use(page.getByRole("button", { name: "Pink" }));
  await expect(page.locator(".place-row").last()).toContainText("Pink");
  await use(page.getByRole("button", { name: "Move up" }));
  await expect(page.locator(".place-row").nth(3)).toContainText("Anywhere");
  await expectAccessible();

  // Delete an empty place (Calls): asks with "It has no tasks.", Keep it returns focus to Delete.
  await use(page.getByRole("button", { name: "Edit Calls" }));
  const deleteCallsBtn = page.getByRole("button", { name: "Delete" });
  await use(deleteCallsBtn);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Delete Calls?");
  await expect(dialog).toContainText("It has no tasks.");
  await expectAccessible();

  await use(dialog.getByRole("button", { name: "Keep it" }));
  await expect(dialog).toBeHidden();
  if (!hasTouch) {
    await expect(deleteCallsBtn).toBeFocused();
  }

  // Pressing Escape in the dialog also keeps it and returns focus to Delete.
  await use(deleteCallsBtn);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  if (!hasTouch) {
    await expect(deleteCallsBtn).toBeFocused();
  }

  // Confirm deleting empty Calls.
  await use(deleteCallsBtn);
  await use(dialog.getByRole("button", { name: "Delete" }));
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Calls deleted.")).toBeVisible();
  await expect(page.locator(".place-row")).toHaveCount(4);

  // Delete Computer with 4 tasks across Ready, Done, Later and Trash.
  await use(page.getByRole("button", { name: "Edit Computer" }));
  await use(page.getByRole("button", { name: "Delete" }));
  await expect(dialog).toContainText("Delete Computer?");
  await expect(dialog).toContainText("Its 4 tasks will move to Anywhere.");
  await use(dialog.getByRole("button", { name: "Delete" }));
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Computer deleted. 4 tasks moved to Anywhere.")).toBeVisible();
  await expect(page.locator(".place-row")).toHaveCount(3);

  // Ready task moved to Anywhere.
  await page.goto("/ready");
  await expect(page.getByText("Ready at computer")).toBeVisible();
  await expect(page.locator(".ready-place-heading, .ready-band-button").first()).toContainText(
    "Anywhere",
  );
});

test("AC-009.4 a slow move keeps focus on the button, and never moves focus to another open row", async ({
  page,
  use,
  hasTouch,
}) => {
  await signUpByHand(page);
  await openSettings(page);

  // Hold each move's answer until released, as a slow server with many tasks would.
  let release: (() => void) | undefined;
  await page.route("**/api/places/*/position", async (route) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await route.continue();
  });
  async function letGo() {
    await expect.poll(() => release !== undefined).toBe(true);
    const held = release;
    release = undefined;
    held?.();
  }

  // While the move is on its way, the pressed button keeps keyboard focus.
  await use(page.getByRole("button", { name: "Edit Errands" }));
  const moveUp = page.getByRole("button", { name: "Move up" });
  await use(moveUp);
  if (!hasTouch) await expect(moveUp).toBeFocused();
  await letGo();
  await expect(page.locator(".place-row").nth(1)).toContainText("Errands");
  if (!hasTouch) await expect(moveUp).toBeFocused();

  // Another slow move: the person opens a different row and reaches its Delete meanwhile.
  await use(page.getByRole("button", { name: "Move down" }));
  await use(page.getByRole("button", { name: "Edit Home" }));
  const deleteHome = page.getByRole("button", { name: "Delete" });
  await deleteHome.focus();
  await letGo();
  await expect(page.locator(".place-row").nth(2)).toContainText("Errands");
  await page.waitForTimeout(300);
  await expect(deleteHome).toBeFocused();
  // Home's row stayed open and in place: the late answer moved nothing else.
  await expect(page.locator(".place-row").nth(3)).toContainText("Home");
});

test("AC-009.4 a drag lands where it's dropped while another place is open, and a cancelled touch or second finger moves nothing", async ({
  page,
  hasTouch,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  const rows = page.locator(".place-row");
  const names = () => page.locator(".place-row-name").allTextContents();

  // Errands' editor is open and tall. Grabbing Computer closes it, so the rows move up under the
  // pointer; the drop must follow the rows as they are now.
  await page.getByRole("button", { name: "Edit Errands" }).click();
  await expect(page.locator(".place-row-editor")).toBeVisible();
  const handle = page.getByRole("button", { name: "Drag to reorder Computer" });
  const box = await handle.boundingBox();
  if (!box) throw new Error("missing handle");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (hasTouch) {
    await handle.evaluate(
      (el, at) =>
        el.dispatchEvent(
          new PointerEvent("pointerdown", {
            pointerId: 7,
            pointerType: "touch",
            isPrimary: true,
            button: 0,
            buttons: 1,
            clientX: at.x,
            clientY: at.y,
            bubbles: true,
            cancelable: true,
          }),
        ),
      { x, y },
    );
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  await expect(page.locator(".place-row-editor")).toHaveCount(0);
  const home = await rows.nth(3).boundingBox();
  if (!home) throw new Error("missing Home");
  const dropY = home.y + home.height * 0.75;
  if (hasTouch) {
    await page.evaluate(
      (at) => {
        const init = {
          pointerId: 7,
          pointerType: "touch",
          isPrimary: true,
          button: 0,
          clientX: at.x,
          clientY: at.y,
          bubbles: true,
          cancelable: true,
        };
        window.dispatchEvent(new PointerEvent("pointermove", { ...init, buttons: 1 }));
        window.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 }));
      },
      { x, y: dropY },
    );
  } else {
    await page.mouse.move(x, dropY, { steps: 8 });
    await page.mouse.up();
  }
  await expect(page.getByText("Computer moved to position 4 of 5.")).toBeVisible();
  expect(await names()).toEqual(["Calls", "Errands", "Home", "Computer", "Anywhere"]);

  // The browser cancels a touch (a call comes in, say): nothing moves.
  const before = await names();
  const anywhere = await page
    .getByRole("button", { name: "Drag to reorder Anywhere" })
    .boundingBox();
  const top = await rows.nth(0).boundingBox();
  if (!anywhere || !top) throw new Error("missing rows");
  await page.getByRole("button", { name: "Drag to reorder Anywhere" }).evaluate(
    (el, at) => {
      const init = (id: number, y: number, primary: boolean) => ({
        pointerId: id,
        pointerType: "touch",
        isPrimary: primary,
        button: 0,
        buttons: 1,
        clientX: at.x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      });
      el.dispatchEvent(new PointerEvent("pointerdown", init(8, at.y, true)));
      window.dispatchEvent(new PointerEvent("pointermove", init(8, at.top, true)));
      window.dispatchEvent(new PointerEvent("pointercancel", init(8, at.top, true)));
    },
    { x: anywhere.x + 10, y: anywhere.y + 10, top: top.y + 5 },
  );
  await page.waitForTimeout(300);
  expect(await names()).toEqual(before);

  // A second finger on another handle, while the first rests, starts no drag of its own.
  const calls = page.getByRole("button", { name: "Drag to reorder Calls" });
  const callsBox = await calls.boundingBox();
  if (!callsBox) throw new Error("missing Calls");
  await calls.evaluate(
    (el, at) => {
      const init = (id: number, y: number, primary: boolean, buttons: number) => ({
        pointerId: id,
        pointerType: "touch",
        isPrimary: primary,
        button: 0,
        buttons,
        clientX: at.x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      });
      const anywhereHandle = document.querySelector(
        'button[aria-label="Drag to reorder Anywhere"]',
      );
      anywhereHandle?.dispatchEvent(new PointerEvent("pointerdown", init(9, at.rest, true, 1)));
      el.dispatchEvent(new PointerEvent("pointerdown", init(10, at.y, false, 1)));
      window.dispatchEvent(new PointerEvent("pointermove", init(10, at.bottom, false, 1)));
      window.dispatchEvent(new PointerEvent("pointerup", init(10, at.bottom, false, 0)));
      window.dispatchEvent(new PointerEvent("pointerup", init(9, at.rest, true, 0)));
    },
    {
      x: callsBox.x + 10,
      y: callsBox.y + 10,
      rest: anywhere.y + 10,
      bottom: anywhere.y + anywhere.height,
    },
  );
  await page.waitForTimeout(300);
  expect(await names()).toEqual(before);
});

test("AC-009.12 a place that failed to save is forgotten on sign-out, so the next account's add is its own", async ({
  page,
  use,
}) => {
  await signUpByHand(page);
  await openSettings(page);
  const sentIds: string[] = [];
  await page.route("**/api/places", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sentIds.push((route.request().postDataJSON() as { id: string }).id);
    return sentIds.length === 1 ? route.abort() : route.continue();
  });

  await use(page.getByRole("button", { name: "Add a place" }));
  await page.locator("#new-place-name").fill("Gym");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await use(page.getByRole("button", { name: "Sign out" }));
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signUpByHand(page);
  await openSettings(page);
  await use(page.getByRole("button", { name: "Add a place" }));
  await page.locator("#new-place-name").fill("Gym");
  await use(page.getByRole("button", { name: "Save" }));
  await expect(page.locator(".place-row-name").getByText("Gym", { exact: true })).toBeVisible();
  expect(sentIds).toHaveLength(2);
  expect(sentIds[1]).not.toBe(sentIds[0]);
});
