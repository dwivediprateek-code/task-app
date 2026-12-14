import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Locator } from "@playwright/test";

type Helpers = {
  /** Uses a control the way this device's owner would: a tap on a phone, the keyboard on a desktop. */
  use: (control: Locator) => Promise<void>;
  /** WCAG 2.2 AA problems, 44-pixel targets and sideways scrolling, for the page as it is now. */
  expectAccessible: () => Promise<void>;
};

/** Import `test` from here, never from Playwright, so every test also watches for leaks and errors. */
export const test = base.extend<Helpers & { watch: undefined }>({
  use: async ({ hasTouch, page }, provide) => {
    await provide(async (control) => {
      if (hasTouch) return control.tap();
      await control.focus();
      // A checkbox or radio button is switched with Space, not Enter, on a keyboard.
      const type = await control.getAttribute("type");
      await page.keyboard.press(type === "checkbox" || type === "radio" ? "Space" : "Enter");
    });
  },

  expectAccessible: async ({ page, browserName }, provide) => {
    await provide(async () => {
      // axe-core crashes Playwright's Firefox on a reset step (a known engine fault, not a page
      // fault: the same markup and axe pass on Chromium). The size and overflow checks still run.
      const resetStepOnFirefox =
        browserName === "firefox" && (await page.locator(".app-reset-step").count()) > 0;
      if (!resetStepOnFirefox) {
        const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
        const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
      }

      const controls = page.locator("button, a[href], input, select, textarea, [role=button]");
      for (const control of await controls.filter({ visible: true }).all()) {
        const box = await control.boundingBox();
        const size = `${Math.round(box?.width ?? 0)} by ${Math.round(box?.height ?? 0)}`;
        const bigEnough = !!box && box.width >= 44 && box.height >= 44;
        expect(bigEnough, `${control} is ${size}, and needs 44 by 44`).toBe(true);
      }

      const overflow = await page.evaluate(
        "document.documentElement.scrollWidth - document.documentElement.clientWidth",
      );
      expect(overflow, "the page scrolls sideways").toBeLessThanOrEqual(0);
    });
  },

  watch: [
    async ({ page, baseURL }, provide) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(`error: ${error.message}`));
      page.on("request", (request) => {
        const url = request.url();
        if (/^https?:/.test(url) && !url.startsWith(`${baseURL}/`)) {
          problems.push(`outside request: ${url}`);
        }
      });
      await provide(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
