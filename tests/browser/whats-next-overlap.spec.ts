import { addDays } from "../../src/shared/day.ts";
import { expect, test } from "./app-test.ts";
import {
  addStepByRequest,
  createProjectByRequest,
  fileByRequest,
  placesOn,
  setResetState,
  signUpByHand,
  todayOn,
} from "./setup.ts";

/**
 * Pairs of controls whose visible parts overlap, on the reset line, the question, the catch box
 * and the menu. The question may slide over tasks (AC-004.6), so task rows aren't counted.
 */
function overlappingControls(): string[] {
  const areas = ".ready-reset, .whats-next, .app-top, .app-menu";
  const shown = [...document.querySelectorAll("button, a[href], input, select, textarea")]
    .filter((control) => control.closest(areas))
    .filter((control) => control.checkVisibility())
    .map((control) => {
      const rect = control.getBoundingClientRect();
      let { left, top, right, bottom } = rect;
      // What a scrolling box has scrolled out of sight isn't visible.
      for (let box = control.parentElement; box; box = box.parentElement) {
        if (box === document.body || box === document.documentElement) break;
        if (getComputedStyle(box).overflowY === "visible") continue;
        const clip = box.getBoundingClientRect();
        left = Math.max(left, clip.left);
        top = Math.max(top, clip.top);
        right = Math.min(right, clip.right);
        bottom = Math.min(bottom, clip.bottom);
      }
      const name =
        control.getAttribute("aria-label") ||
        control.textContent?.trim() ||
        control.closest("label")?.textContent?.trim() ||
        control.id;
      const inQuestion = control.closest(".whats-next") !== null;
      return { name, inQuestion, left, top, right, bottom };
    })
    .filter((box) => box.right - box.left > 1 && box.bottom - box.top > 1);

  const found: string[] = [];
  // The question is opaque, so a control under its heading or its padding is covered too.
  const question = document.querySelector(".whats-next")?.getBoundingClientRect();
  if (question) {
    for (const a of shown) {
      if (a.inQuestion) continue;
      const across = Math.min(a.right, question.right) - Math.max(a.left, question.left);
      const down = Math.min(a.bottom, question.bottom) - Math.max(a.top, question.top);
      if (across > 1 && down > 1) found.push(`${a.name} / the question`);
    }
  }
  for (const [index, a] of shown.entries()) {
    for (const b of shown.slice(index + 1)) {
      const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (across > 1 && down > 1) found.push(`${a.name} / ${b.name}`);
    }
  }
  return found;
}

for (const otherTasks of [0, 6]) {
  const when = otherTasks === 0 ? "with nothing else ready" : "with other tasks ready";
  test(`AC-011.4 "What's next for…?" leaves the reset line's buttons clear, ${when}`, async ({
    page,
    use,
    hasTouch,
  }) => {
    // An iPhone with Safari's bars showing, and a short laptop window. On a tall screen the
    // question never reaches the reset line.
    await page.setViewportSize(
      hasTouch ? { width: 390, height: 660 } : { width: 1280, height: 560 },
    );
    await signUpByHand(page);
    await setResetState(page, { signUpOn: addDays(await todayOn(page), -8) });
    const [place] = await placesOn(page);
    if (!place) throw new Error("the default places are missing");
    const project = await createProjectByRequest(page, "Kitchen repair");
    await addStepByRequest(page, project.id, "Ring the plumber", place.id);
    for (let index = 0; index < otherTasks; index += 1) {
      await fileByRequest(page, { original: `Another task ${index + 1}`, placeId: place.id });
    }

    await page.goto("/ready");
    await expect(page.getByText("Time for your weekly reset")).toBeVisible();
    await use(page.getByRole("checkbox", { name: "Tick Ring the plumber" }));
    const question = page.locator(".whats-next");
    await expect(question).toBeVisible({ timeout: 15_000 });
    await expect(question).toHaveAttribute("data-armed", "true");
    await page.evaluate(() => window.scrollTo(0, 0));

    await expect.poll(() => page.evaluate(overlappingControls)).toEqual([]);

    // The whole of the question's last answer is still within reach, by scrolling inside it.
    const notNow = page.getByRole("button", { name: "Not now" });
    await notNow.scrollIntoViewIfNeeded();
    await expect(notNow).toBeInViewport();

    await page.evaluate(() => window.scrollTo(0, 0));
    await use(page.getByRole("button", { name: "Not this week" }));
    await expect(page.getByText("Time for your weekly reset")).toHaveCount(0);
  });
}
