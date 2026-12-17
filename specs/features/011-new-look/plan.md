# 011 New look: plan

Status: Agreed

Builds [requirements.md](requirements.md). The picture is [new-look.html](../../product/design/new-look.html): sections "B+A" (light), "Dark mode" and "Light and dark toggle" (the sliding switch, option A). Tokens are in [screens](../../product/screens.md). Read D-120 to D-125 in the [decision log](../../interview/decision-log.md) first: D-125 explains why the last look drifted, and this plan exists to stop that happening again.

**Builder:** "Build, risky" in [models](../../../docs/sdd/models.md) (`claude-sonnet-5-5` on `claudeAgent_claude_personal`, `effort: high`), because the plan touches offline use (the font and `theme.js` in the worker's files, the mode kept offline) and the sign-in screens. The check and independent review are Gemini 4 Neon; because it touches the sign-in screens, GLM-5.3-Flash reviews too. Start from `main` at 847ce63 or later: the weekly reset fixes there changed `sorting.tsx`, `sorting.css`, `place-picker.tsx`, the reset steps and `tests/browser/app-test.ts`.

## Approach

1. **Tokens first.** `src/web/ui/tokens.css` becomes the only place with raw values: semantic colours (`--bg`, `--surface`, `--raised`, `--text`, `--text-quiet`, `--line`, `--ink`, `--on-ink`, `--focus`, `--attention`), place fills (`--place-fill`, `--place-text`), spacing (`--space-1` to `--space-6`: 4, 8, 12, 16, 24, 32 px), corners (`--radius-control` 10 px, `--radius-card` 16 px, `--radius-round`) and a type scale (`--text-s`, `--text-m`, `--text-l`, `--text-xl`, `--text-xxl`). Dark values are set under `:root[data-theme="dark"]` and under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }`. Every other stylesheet uses only these names.
2. **Shared building blocks** in `src/web/ui`: button (main and quiet), card, link row, count pill, round tick, place tile, two-part switch (Who), field, and the sun and moon switch. Feature stylesheets only arrange them.
3. **One layout in `app-layout.tsx`.** At 720 px and wider: a menu column on the left (the four links, then the sun and moon switch at its foot) and a content column with the catch box, Not saved strip, offline line and update notice on top. Narrower: the catch box and switch on top, and the menu as a bar fixed to the bottom, clear of the safe area, hidden while a text field has focus and the keyboard is open (D-128), so it never covers what is being typed. The menu comes before the catch box in the page (D-122). The Unsorted link keeps its accessible name "Unsorted (5)": the brackets stay as visually hidden text around the count pill, so existing tests keep working.
4. **Light or dark, per device.** `src/web/data/theme.ts` reads and writes `localStorage["taskapp-theme"]` (`"light"`, `"dark"` or nothing, meaning follow the device), inside try/catch with a memory fallback. It follows `matchMedia("(prefers-color-scheme: dark)")` while nothing is stored, and sets `data-theme` on `<html>` and the `theme-color` meta. A tiny same-origin script `src/web/public/theme.js`, loaded with no `defer` in `<head>` before the stylesheet, does the same before the first paint, so no screen flashes. The content security policy allows it as `'self'` with no change, and the build's file list puts it in the offline worker's files on its own.
5. **Guards that run in `scripts/check.sh` (AC-011.12):**
   - `scripts/check-look.ts`, added to `project-checks.sh` as the fast step "look tokens", fails on a colour literal (`#…`, `rgb(`, `hsl(`, named colours except `transparent`, `currentColor` and `inherit`), a `border-radius` or `font-size` that isn't a `var(--…)` (or `0`, `50%`, `inherit`) in any `src/web/**/*.css` except `tokens.css`. It starts with an allowlist of the existing files, and each task deletes the files it converts from that list. The list must be empty by the last task.
   - `src/web/ui/contrast.test.ts` reads `tokens.css` and the eight place colours from `src/shared`, computes `color-mix` the same way as the browser (sRGB), and asserts at least 4.5 to 1 for every text and background pair in light and dark.
   - `tests/browser/look.spec.ts` uses `toHaveScreenshot` on Ready, sorting, Unsorted, Settings and sign in, on a phone and a desktop, in light and dark, with fixed sample tasks and a fixed clock. It runs only in the two Chromium projects (`phone-android`, `desktop`), because the same engine renders the same pixels. Tolerance: `maxDiffPixelRatio: 0.01`. The baselines are made on this computer and committed only after the owner approves them.
6. **Owner checkpoints.** `scripts/look-compare.ts` puts the mock-up's frame beside the real screen, on a phone and a desktop, in one picture per screen, in `test-results/look-compare/`. The implementer shows these to the owner at three milestones: after the menu and tokens, after Ready, and after sorting. Then it carries on only after a yes.

## Alternatives rejected

- **A CSS framework (Tailwind) or a component library.** A new dependency and a rewrite of every screen's markup, for no visual gain over tokens. The project already has plain CSS files per area.
- **Keeping the choice on the account.** Needs a database column, a route and syncing. The owner chose per device (D-123, D-124).
- **Setting the mode in React only.** The first paint would show the device's mode and then flip. A blocking script of a few lines avoids the flash. An inline script would need the security policy loosened.
- **Screenshot tests on all four browsers.** WebKit and Firefox draw text slightly differently between runs and machines, so they would fail for no reason. The accessibility and behaviour tests still run on all four.
- **An icon package.** Four menu icons, a sun, a moon and a tick are small inline SVG drawings (D-122).

## Data and API changes

None. No migration, no route, no server change. One new key on each device, `localStorage["taskapp-theme"]`, which sign-out and the saved-copies clean-up must leave alone (they remove only their own keys today; a test proves it). Undo: delete the key, and the app follows the device.

New dependency: `@fontsource/plus-jakarta-sans` pinned at `5.3.1` (OFL 1.1, D-121). Removed: `@fontsource/overpass`. Import only the Latin 400, 600, 700 and 800 files.

## Tasks

Each task is one small commit on `feat/011-new-look` that leaves `bash scripts/check.sh` green and ends with `Spec: 011`.

- [x] 1. **Font and light tokens** (AC-011.1). Install the font, remove Overpass, rewrite `tokens.css` with the semantic, spacing, corner and type tokens in light. Keep the old names (`--ink`, `--paper`, `--blue`…) as aliases until task 12, so screens don't break. Find out why sign in showed a fallback font (probably the font arriving after the first paint on a cold visit) and fix it so no fallback shows once loaded, with no layout jump. Files: `package.json`, `src/web/ui/tokens.css`, `index.html`.
- [x] 2. **Look check, with allowlist** (AC-011.12). `scripts/check-look.ts`, the `"look"` npm script, a step in `project-checks.sh`, and `scripts/look-allowlist.txt` listing every current stylesheet. A unit test for the checker in `scripts/check-look.test.ts` (a file with `#fff` fails, one with `var(--text)` passes, an allowlisted file is skipped).
- [x] 3. **Contrast test, light** (AC-011.4, AC-011.12, N-002). `src/web/ui/contrast.test.ts` for ink on all eight place colours, and text and quiet text on `--bg`, `--surface` and `--raised`.
- [x] 4. **Shared building blocks** (AC-011.6). Restyle `button`, `field`, `tick-row` (a 22 px round mark drawn inside a 44 px native checkbox with `appearance: none`; ticked shows a filled circle and white tick), `place-buttons` (tiles, with an ink ring and tick mark when `aria-pressed="true"`), and add `card.css`, `link-row.css`, `count-pill.tsx` and `segmented.css`. Remove their files from the allowlist.
- [x] 5. **Menu and layout** (AC-011.2, AC-011.3). `app-layout.tsx`, `app.css`, a new `src/web/app/menu-icons.tsx`. Side column and bottom bar, the Unsorted count pill with the hidden brackets, a bar hidden while typing, safe-area padding, and a bottom margin on the content so the bar hides nothing. Sorting and reset steps on a phone still hide both. Update the shortcut dialog's look. Browser test `tests/browser/menu-look.spec.ts`: the current link is marked, tab order is menu, catch box, screen on a desktop, the bar is at the bottom and 44 px on a phone and hides while the catch box has focus and the keyboard is open.
- [x] 6. **Milestone 1: show the owner.** `scripts/look-compare.ts` and the pictures for the menu and an empty Ready. **Stop and wait for a yes.**
- [x] 7. **Ready** (AC-011.4). `ready.css`, `reset-line.css`, `whats-next.css`: full colour cards, white count pills, ink small text, 16 px phone margins (fixes the missing margin), five columns at 1280 beside the menu. Extend `tests/browser/ready.spec.ts` with the margin and 1280 checks.
- [x] 8. **Milestone 2: Ready beside its picture.** **Stop and wait for a yes.**
- [x] 9. **Sorting** (AC-011.5). `sorting.css`, `step-form.css`, `date-fields.css`, `choice-dialog.css`, `with-whom-dialog.css`, `project-select`: progress bar beside the existing words, Who as a two-part switch, tiles, the button bar at the foot, one column on a desktop. Check `tests/browser/sorting*.spec.ts` still pass unchanged.
- [x] 10. **Milestone 3: sorting beside its picture.** **Stop and wait for a yes.**
- [x] 11. **Lists and rows** (AC-011.6, AC-011.7). `tasks.css` (Unsorted), `lists.css`, `more.css`, `projects.css`, `project-row.css`, `note-text.css`, `date-words.css`, `offline-line.css`: whole-row links, no underlines outside sentences, count pills.
- [x] 12. **The other screens** (AC-011.7). `task-page.css`, `reset.css`, `settings.css`, `places-settings.css`, `shortcut-list.css`, `shortcut-switch.css`, `accounts.css`, `ask-dialog.css`, `shortcut-dialog.css`. Settings sections become cards. "Back to Ready" and every other link loses the browser blue. Remove the old token aliases. The allowlist is now empty: delete the file and the allowlist code path.
- [ ] 13. **Dark tokens and the switch** (AC-011.10, AC-011.11). Dark values in `tokens.css`, `src/web/data/theme.ts` with `theme.test.ts` (stored, not stored, device changes, storage throws), `src/web/public/theme.js`, two `theme-color` metas with `media` in `index.html` that the script replaces when a mode is chosen, and `src/web/ui/theme-switch.tsx` (a `button` with `aria-pressed`, label "Dark mode", 44 px tap area, knob slide off under reduced motion). Extend the contrast test to dark. Browser test `tests/browser/theme.spec.ts`: follows the device until used (`page.emulateMedia`), one tap changes every screen with no reload, the choice survives reload, sign-out and sign-in, and offline; sign in has no switch and uses the saved mode; no flash (read `data-theme` from the first `DOMContentLoaded`); private-window storage failure; sign-out leaves the key.
- [ ] 14. **Hard cases** (AC-011.8). `tests/browser/look-hard-cases.spec.ts`: eight places, a 40 character place name, a 500 character task, 320 px wide, 640 px wide desktop as 200% zoom, and `reducedMotion: "reduce"`. Nothing overlaps (no two control boxes intersect), no sideways page scroll except Ready's columns.
- [ ] 15. **Accessibility in both modes** (AC-011.9). Run `expectAccessible()` on every screen in light and dark, on both devices, in `tests/browser/look-access.spec.ts`. Fix what it finds.
- [ ] 16. **Screenshot tests** (AC-011.12). `tests/browser/look.spec.ts`, its Chromium-only rule in `playwright.config.ts`, fixed sample data and clock. Make the baselines on this computer, run `look-compare.ts` once more for every screen, and **stop for the owner to approve the pictures**. Record the approval in `validation.md`, then commit the baselines.
- [ ] 17. **Records.** `CHANGELOG.md`, `specs/architecture.md` (`theme.js`, the theme key, the look check), `docs/PREVIEW.md` if anything changed there. Add to `.claude/skills/sdd-validate/SKILL.md` a step that runs `look-compare.ts` and puts the pictures in front of the owner for any feature that changes a screen, and that a changed screenshot baseline needs the owner's yes.

## Test strategy

| Criterion | Unit | Browser (phone and desktop) |
|---|---|---|
| AC-011.1 | | `look.spec.ts` (sign in), `theme.spec.ts` offline, the `watch` fixture fails on any outside request |
| AC-011.2, AC-011.3 | | `menu-look.spec.ts`, existing menu and shortcut tests |
| AC-011.4 | `contrast.test.ts` | `ready.spec.ts`, `look.spec.ts` |
| AC-011.5 | | existing `sorting*.spec.ts`, `look.spec.ts` |
| AC-011.6, AC-011.7 | `check-look.test.ts` | `look-access.spec.ts`, `look.spec.ts` |
| AC-011.8 | | `look-hard-cases.spec.ts` |
| AC-011.9 | | the whole browser suite, `look-access.spec.ts` |
| AC-011.10 | `theme.test.ts` | `theme.spec.ts` |
| AC-011.11 | `contrast.test.ts` | `look.spec.ts` dark, `look-access.spec.ts` dark |
| AC-011.12 | `check-look.test.ts`, `contrast.test.ts` | `look.spec.ts` |

## Risks and stop points

Stop and ask the owner when:

- a milestone in tasks 6, 8, 10 or 16 is reached. Show the side-by-side pictures and wait.
- the real screen can't match the picture without changing behaviour or words. The spec wins over the picture, so ask, don't improvise.
- screenshot tests differ between this computer and CI by more than the tolerance. Don't raise the tolerance or skip them; report it.
- an existing test needs more than a selector change to pass. That means behaviour changed.
- the font files come to more than 120 KB, or anything wants another package.
- an accessibility failure can only be fixed by changing a colour from the picture.

Other risks: an iPhone's keyboard and fixed bars behave differently from the emulator, so the owner tries the bottom bar on a real phone at validation. `color-mix` needs current browsers, which N-006 already requires.
