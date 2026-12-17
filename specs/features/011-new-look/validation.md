# 011 New look: validation

Validated on: 2026-12-17
Commit: 33965f2

## Automated

Every acceptance criterion (AC-011.1 to AC-011.12) and N-001/N-002/N-006 is traced to passing automated tests below; zero orphaned criteria.

| Criterion | Test | Result |
|---|---|---|
| AC-011.1 | `tests/browser/look.spec.ts` (sign in), `tests/browser/theme-worker.spec.ts` (offline font & mode), `tests/browser/app-test.ts` `watch` fixture (zero outside requests), `dist/web/assets/*.woff2` = 48 KB (≤ 120 KB, N-001) | Pass |
| AC-011.2 | `tests/browser/menu-look.spec.ts` (desktop column, icon+word, Unsorted pill, current page raised+bold+`aria-current`, catch box beside menu, Tab order menu → Dark mode → catch box → screen), `tests/browser/shortcuts.spec.ts` | Pass |
| AC-011.3 | `tests/browser/menu-look.spec.ts` (phone fixed bottom bar, 44×44 targets, safe-area padding, bottom clearance, keyboard-open hiding via `visualViewport`, "What's next?" above bar, sorting hides menu & box), `tests/browser/theme.spec.ts` (reset step hides menu & switch) | Pass |
| AC-011.4 | `src/web/ui/contrast.test.ts`, `tests/browser/ready.spec.ts` (16 px phone margin, 5 columns at 1280 px, round tick & struck-through done within 150 ms), `tests/browser/whats-next-overlap.spec.ts`, `tests/browser/look.spec.ts` | Pass |
| AC-011.5 | `tests/browser/sorting.spec.ts`, `tests/browser/sorting-look.spec.ts`, `tests/browser/sorting-leaving.spec.ts`, `tests/browser/sorting-other.spec.ts`, `tests/browser/sorting-dates.spec.ts`, `tests/browser/sorting-trouble.spec.ts`, `tests/browser/look.spec.ts` | Pass |
| AC-011.6 | `scripts/check-tokens.mjs`, `scripts/check-look.test.ts`, `tests/browser/rows-look.spec.ts` (whole-width rows, hover & dark/light pressed looks, no underlines outside sentences, no browser blue), `tests/browser/screens-look.spec.ts`, `tests/browser/look-access.spec.ts` | Pass |
| AC-011.7 | `tests/browser/screens-look.spec.ts` (Settings cards, task panel beside list on desktop & flush on phone dark, phone reset step margins & scrolling, coral error boxes on Sign in and Settings), `tests/browser/look-access.spec.ts`, `tests/browser/look.spec.ts` | Pass |
| AC-011.8 | `tests/browser/look-hard-cases.spec.ts` (8 places, 40-char place name, 500-char task, 320 px phone, 640 px desktop 200% zoom, `reducedMotion: "reduce"` zero transitions) | Pass |
| AC-011.9 | Whole browser & server test suite (`vitest run`, `playwright test` on phone and desktop), `tests/browser/look-access.spec.ts` (axe-core + 44×44 + no overflow on every screen, light & dark) | Pass |
| AC-011.10 | `src/web/data/theme.test.ts`, `tests/browser/theme.spec.ts` (follows device until first use, immediate switch without reload, Space/Enter, survives reload/sign-out/sign-in, no switch on auth/phone sort/phone reset step, no flash on `DOMContentLoaded`, private-window storage fallback, reduced motion), `tests/browser/theme-worker.spec.ts` (offline) | Pass |
| AC-011.11 | `src/web/ui/contrast.test.ts` (dark `#121417`/`#1a1d21`/`#e8eaed`, washed place cards & tiles, `prefers-color-scheme` parity, ≥4.5:1 text & ≥3:1 focus/tick contrast), `tests/browser/look.spec.ts` (dark), `tests/browser/look-access.spec.ts` (dark) | Pass |
| AC-011.12 | `scripts/check-tokens.mjs`, `scripts/check-look.ts`, `scripts/check-look.test.ts`, `src/web/ui/contrast.test.ts`, `npm run test:look` (`tests/browser/look.spec.ts` in Playwright Docker `v1.65.1-noble`, 20/20 baselines pass) | Pass |

Output of `bash scripts/check.sh` on `33965f2` (clean tree, 7m 34s):

```text
spec-gate: ok (011-new-look is Implementing)
  ok    format and lint
  ok    types
  ok    boundaries
  ok    secrets
  ok    ruled-out words
  ok    look tokens
  ok    look tokens, strict
  ok    file size
  ok    database
  ok    rule and server tests
  ok    browser tests, phone and desktop
  ok    screenshots, phone and desktop, light and dark
  ok    dependency audit
check: ok
```

## Owner approvals of the look

| Milestone | Pictures | Owner's answer | Date |
|---|---|---|---|
| 1. Menu and tokens | `test-results/look-compare/menu-phone.png`, `menu-desktop.png`, `ready-empty-phone.png`, `ready-empty-desktop.png` at 9330b41 | "Go": approved, with the darker quiet grey (D-129) and "selected" for place tiles (D-130). To fix in task 7: no "0" badge on Unsorted, no resize grip on the catch box | 2026-12-17 |
| 2. Ready | `test-results/look-compare/ready-phone.png`, `ready-desktop.png`, `ready-empty-*.png`, `menu-no-badge-*.png` at 64ebe87 | "Go": approved, with due and overdue dates as the picture's dark tag (D-132). To fix next: on a phone, "What's next for…?" covers "Not this week" | 2026-12-17 |
| 3. Sorting | `test-results/look-compare/sorting-phone.png`, `sorting-desktop.png`, `ready-*.png` at d5b353c | "Go": approved. The random browser failures (offline time zone, offline sign-in, reset start, whole journey) happen on main too and are fixed separately on main first | 2026-12-17 |
| 4. Screenshot baselines | The 20 pictures in `tests/browser/look-baselines/`: Ready, sorting, Unsorted, Settings and sign in, on a phone and a desktop, in light and dark, made at c66ca51 and shown as two sheets | "Go": approved as they are | 2026-12-17 |
| 5. v1 polish (D-136) | 8 of those baselines re-taken at 428d509: sorting and Settings, on a phone and a desktop, in light and dark, shown beside the approved pictures. The other 12 are unchanged | "Merge": approved | 2026-12-17 |

## Device checks

Walked against the live Tailscale preview (`https://prateek-ubuntu.tailbfa444.ts.net:10443`) using Playwright Chromium (T3 Code's built-in `preview_open` is blocked by Ubuntu AppArmor on this host). Tested as a brand-new first-time user with zero instructions on Desktop (`1280×800`, mouse & keyboard) and Phone (`iPhone 15` `393×852` portrait, `667×375` narrow landscape, and `852×393` wide landscape, touch only), in light and dark mode, including empty and error states. Side-by-side comparison pictures against `specs/product/design/new-look.html` were generated via `scripts/look-compare.ts` (light and dark, 36 PNGs in `test-results/look-compare/`).

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-011.1 | Phone, touch | Opened `/sign-in`, signed up, checked computed font (`Plus Jakarta Sans`) and network log | `document.fonts.check('16px "Plus Jakarta Sans"') === true`, 0 external requests; `theme-worker.spec.ts` offline | Pass |
| AC-011.1 | Desktop, keyboard and mouse | Opened `/sign-in` and signed up on cold visit; checked font & network | 4 Latin WOFF2 files (48 KB total), 0 external requests, no fallback flash | Pass |
| AC-011.2 | Desktop, keyboard and mouse | Navigated Ready, Unsorted, Projects, More; caught thoughts to verify badge; Tabbed through page; pressed `?` | Left column menu with raised current item, catch box top, Tab order menu → Dark mode → box → screen, shortcuts dialog works | Pass |
| AC-011.3 | Phone, touch | Walked Ready, Unsorted, More, Sort, Reset step in portrait (`393×852`) and landscape (`667×375`, `852×393`) | Fixed bottom bar on `<720px` (switches to left column at `852px`), zero horizontal overflow, sort & reset step hide menu and box | Pass (real iPhone keyboard/safe-area left for owner) |
| AC-011.4 | Phone, touch | Opened empty Ready, then Ready with filed tasks; tapped bands and ticked task | Stacked coloured bands with 16 px margins, one open, filled tick & strikethrough immediately | Pass |
| AC-011.4 | Desktop, keyboard and mouse | Opened empty Ready, then Ready with tasks; ticked task and clicked Undo | Full-colour columns, white count pills, ink small text, dark due tags, tick feedback in 48 ms | Pass |
| AC-011.5 | Phone, touch | Opened Sort on phone, checked sticky bottom bar, Who switch, place tiles, error states | `look-compare/sorting-phone.png` & `-dark.png` match mock-up; sticky bottom bar with widest "File it" | Pass |
| AC-011.5 | Desktop, keyboard and mouse | Opened Sort, submitted empty First step + no place to inspect coral errors, then filed to Calls and Computer | Progress bar beside "2 more after this", coral error pills & input ring, green "Filed in…" notice | Pass |
| AC-011.6 | Phone, touch | Checked Unsorted, Projects, More, Later empty state, and pressed look in light & dark | Whole-width rows, no browser blue, no underlines outside sentences, 3 px focus rings | Pass (dark press fixed in `33965f2`) |
| AC-011.6 | Desktop, keyboard and mouse | Checked hover & pressed states on More and lists in light & dark, checked keyboard focus rings | Distinct hover (`--surface`) and pressed (`color-mix(12% --ink, --raised)`) in both modes | Pass (fixed in `33965f2`) |
| AC-011.7 | Phone, touch | Opened Task detail (dark), Projects, More, Later empty, Weekly reset step 3 (dark), Settings, Sign in error | After `33965f2`: Sign in/Settings errors in coral box, Task detail flush on dark `--bg`, Reset step 3 has 16 px margins & scrolls cleanly | Pass (3 defects caught & fixed in `33965f2`) |
| AC-011.7 | Desktop, keyboard and mouse | Opened Task detail beside list, Projects split view, More, Later empty, Weekly reset steps 1 & 3, Settings cards, Sign in error | Consistent cards, rows, fields, buttons, yellow current row, Settings section cards | Pass (error box fixed in `33965f2`) |
| AC-011.8 | Phone, touch | Covered by `look-hard-cases.spec.ts` at 320 px + reduced motion and live landscape `667×375` | Zero control overlaps, zero sideways scroll, tiles wrap, zero transitions with reduced motion | Pass |
| AC-011.8 | Desktop, keyboard and mouse | Covered by `look-hard-cases.spec.ts` at 640 px (200% zoom) + reduced motion | Zero overlaps, zero sideways scroll, tiles wrap, zero transitions with reduced motion | Pass |
| AC-011.10 | Phone, touch | Tapped Dark mode switch beside catch box; verified hidden on Sort and Reset step; verified no switch on Sign in | Immediate switch with no reload; dark mode persists across routes | Pass (real iPhone bar colour left for owner) |
| AC-011.10 | Desktop, keyboard and mouse | Toggled Dark mode at foot of menu with Space/Enter; signed out & verified persistence on Sign in | Immediate switch, focus ring clear, persists after reload & sign-out | Pass |
| AC-011.11 | Phone, touch | Walked Ready, Task, More, Reset step 3, Sort, Settings, Sign in in dark mode | `#121417` bg, `#E8EAED` text, washed place cards/tiles, full-colour active tile with white ring & tick | Pass |
| AC-011.11 | Desktop, keyboard and mouse | Walked Ready, Task, Projects, More, Later, Reset steps 1 & 3, Shortcuts dialog, Settings, Sign in in dark mode | Parity with light mode; all contrast checks ≥ 4.5:1 | Pass |

## Still works

Ran through the end-to-end journey on the live preview (sign up → empty Ready → catch 3 thoughts → Unsorted count updates → Sort with validation error & filing → Ready tick + Undo → open Task detail → Projects create & view → More & empty Later → Weekly reset start, step 1 skip, step 3 stuck project → `?` keyboard shortcuts dialog) plus the full existing 001–010 browser and server test suites in `bash scripts/check.sh`. No behaviour regressions found.

## Independent review

Two independent reviewers (zero product code edited by either reviewer):
- **Gemini 4 Neon** (this thread): Lens A (staff engineer — correctness & security) + Lens B (design director — 10-point Visual Craft Scorecard + live walkthrough).
- **GLM-5.3-Flash** (`opencode`, `variant: high`): independent second review required by `docs/sdd/models.md` because feature 011 touches sign-in screens.

### Security & correctness findings

- **Security (both Neon and GLM-5.3-Flash): Pass, zero findings.** No changes to `src/server/`, CSP (`default-src 'self'`), cookies, or auth logic. `src/web/public/theme.js` is same-origin, read-only on `localStorage["taskapp-theme"]`, wrapped in `try/catch`, with no injection surface. `localStorage["taskapp-theme"]` is per-device by design (D-123/D-124) with no PII or account data; sign-out intentionally preserves it. `@fontsource/plus-jakarta-sans` is pinned at `5.3.1` (OFL), `npm audit` clean. GLM-5.3-Flash independently verified the `.github/workflows/check.yml` `actions/setup-node` SHA (`8fccf151…c8fd1e94f9c5ce`) matches the real `v7.2.0` tag and repairs a broken 42-char SHA on `main`.
- **Confirmed defects found by Neon & fixed by Builder (`claude-sonnet-5-5`) in `33965f2`:**
  1. *(Blocker)* `src/web/ui/screen.css:32-39` omitted `.account-problem` and `.settings-problem` from the coral attention box rule, leaving Sign in, Sign up, New password, and Settings error alerts unstyled. Fixed + browser regression tests added.
  2. *(Blocker)* `src/web/features/task/task-page.css:115-119` cleared padding/border on `.task-panel` on phones without clearing `background: var(--raised)`, rendering a zero-padding grey slab in dark mode. Fixed (`background: transparent`) + phone dark regression test added.
  3. *(Blocker)* `src/web/features/reset/reset.css:139-167` inherited `padding: 0` from `.app-sorting .app-main` on phone `/reset/step`, slamming `Back`, `Stop`, and steps 2–5 against the viewport edges (clipping the step `<h2>` focus ring) and trapping step 3's form inside a nested scroll container (273 px hidden). Fixed with screen padding, safe-area bottom inset, and scoping the inner scroller to step 1 + regression test added.
  4. *(Important)* `:active` on list rows and quiet buttons (`rows.css`, `link-row.css`, `project-row.css`, `projects.css`, `button.css`) mixed `10% --ink` into `--bg`, producing `#27292c` against resting `--raised` `#262a30` in dark mode (0.6 RGB delta). Fixed to `12% --ink` into `--raised` + dark-mode press test added.
- **Dropped / non-blocking notes from GLM-5.3-Flash:**
  - `scroll-padding-bottom: calc(4rem ...)` in `app.css` (dropped: `--menu-bar` is scoped to `.app`, not `:root`/`html`, so `var(--menu-bar)` on `html:has(.app-menu)` would break).
  - Phone `.sort-actions` `padding-inline: var(--space-3)` vs `--space-4` (dropped from fix batch: changing it would alter the owner-approved `sorting-phone-*.png` baselines; logged as polish).

### 10-point Visual Craft Scorecard (Lens B)

Graded against `specs/product/screens.md`, `specs/product/design/new-look.html` (via `scripts/look-compare.ts`), and the 20 owner-approved baselines in `tests/browser/look-baselines/`:

| # | Criterion | Grade | Notes |
|---|---|---|---|
| 1 | First-impression calm & clarity *(taste)* | **Pass** | Calm neutral canvas, crisp hierarchy, immediate primary actions on every screen. |
| 2 | Token & colour discipline *(blocks)* | **Pass** | Zero raw colours/radii/font sizes outside `tokens.css`; enforced by both `check-tokens.mjs` and strict `npm run look`. |
| 3 | Optical typography & alignment *(taste)* | **Polish** | Clean Plus Jakarta Sans scale & baselines. Polish note for `sdd-polish`: add `font-variant-numeric: tabular-nums` on `.count-pill`, `.date-words`, and `.sort-left`. |
| 4 | Spacing rhythm & density *(taste)* | **Polish** | Clean margins and rhythm on core screens. Polish notes: `places-settings.css` still has raw `0.5rem`/`0.75rem` gaps; phone `.sort-actions` uses 12 px inset vs 16 px; step 1 `.reset-problem` uses `padding-inline` rather than `margin-inline`. |
| 5 | Touch & ergonomic craft *(blocks)* | **Pass** | 22 px round ticks inside 45 px native checkboxes; ≥44×44 targets verified by `expectAccessible`; thumb-zone "File it" & bottom bar; safe-area CSS in place. |
| 6 | Tactile feel & zero layout shift *(blocks)* | **Pass** | Visible 3 px focus rings in light & dark (phone reset clipping fixed in `33965f2`), tick feedback in ~48 ms, distinct hover & dark/light pressed states, `prefers-reduced-motion` respected everywhere, font preloaded with `font-display: block`. |
| 7 | Light & dark parity *(blocks)* | **Pass** | Purpose-designed dark surfaces (`#121417`/`#1a1d21`/`#262a30`) and washed place cards/tiles; ≥4.5:1 contrast proven for all 8 place colours in both modes; phone dark task slab fixed in `33965f2`. |
| 8 | Empty, loading & error states *(blocks)* | **Pass** | Warm empty cards with clear CTA; coral attention boxes now cover Sign in and Settings errors too (`33965f2`). |
| 9 | Cross-screen consistency *(taste)* | **Pass** | Ready, Sort, Unsorted, Projects, Task, More, Weekly reset, Settings, and Auth screens share one visual language. Minor dead CSS declaration in `app.css` (`grid-template-columns: none` before `display: flex`) and missing `value` attrs on `WhoSwitch` radios logged as polish. |
| 10 | Anti-slop check *(blocks)* | **Pass** | Zero banned tells, zero raw browser defaults, zero unstyled `<dialog>`s or blue underlined links. |

## Final verdict (risky feature)

- **Reviewer:** Claude Opus 5.5 (`claudeAgent_claude_personal`, `effort: high`, read-only).
- **Verdict:** **Approve for hand-over.** Confirmed every acceptance criterion has real evidence (only 2 lines deleted across all 001–010 tests, solid no-flash/private-window/offline/contrast/screenshot tests, 48 KB Latin WOFF2 font budget).
- **Weaker spots noted (non-blocking):** simulated `visualViewport` keyboard (not real iOS), static `#ffffff` `manifest.webmanifest` `theme_color` on an installed Home Screen app (covered by owner try-out #2; if it fails, treat as a Middle Lane bug fix), and 640 px viewport stand-in for 200% zoom.
- **Before merge:** ran `TZ=UTC PW_ALL_BROWSERS=1 npx playwright test --project=phone-android --project=desktop-firefox` locally on `33965f2` (855 tests, 4m 47s): 100% of `phone-android` and 100% of feature 011 tests on `desktop-firefox` passed (854/855); the lone failure was the pre-existing `offline-screens.spec.ts:111` (AC-010.6 offline time zone) Firefox race noted at milestone 3, which passed on targeted re-run (`16 passed, 1 flaky`, exit 0).

## For the owner to try

Preview link: https://prateek-ubuntu.tailbfa444.ts.net:10443

1. **Phone (real iPhone):** Tap the catch box so the iOS keyboard opens, type a thought, and check that the bottom bar steps aside and never covers the input or Add — then close the keyboard and check the bar clears the iPhone home indicator.
2. **Phone (real iPhone):** Switch to dark mode using the sun/moon switch beside the catch box, reload, and check that the Safari address bar (and the Home Screen app status bar, if installed) matches the dark background with no light flash.
3. **Phone:** Open a task from Ready in dark mode and open a Weekly reset step (if you have a reset open) to check the screen margins and dark background.
4. **Desktop:** Press `Tab` from a fresh reload to confirm focus moves through the left menu → Dark mode switch → catch box → screen, and try toggling Dark mode with `Space` / `Enter`.
5. **Desktop or Phone:** Try a wrong password on Sign in (or sign out and back in) to confirm the coral error box shows and your chosen light/dark mode stays across sign-out.

## Not verified

- **Real iPhone (iOS Safari & Home Screen standalone app):** bottom bar behaviour with the real iOS virtual keyboard, iOS home indicator safe area, and whether the Safari browser bar / Home Screen status bar matches dark mode (note `manifest.webmanifest` keeps static `#ffffff` `theme_color`/`background_color`, overridden at runtime by `<meta name="theme-color">`).
- **GitHub Actions CI:** nothing has been pushed to the remote, so the new `look` CI job and restored `actions/setup-node` commit SHA in `.github/workflows/check.yml` have not run on GitHub yet.
- **T3 Code built-in preview browser (`preview_open`):** blocked by Ubuntu AppArmor on this host; live walkthrough used Playwright Chromium against the real Tailscale preview URL instead.
