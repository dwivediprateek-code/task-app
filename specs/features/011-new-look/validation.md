# 011 New look: validation

Validated on:
Commit:

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-011.1 | `tests/browser/look.spec.ts` (sign in), `tests/browser/theme.spec.ts` (offline) | |
| AC-011.2 | `tests/browser/menu-look.spec.ts` | |
| AC-011.3 | `tests/browser/menu-look.spec.ts` | |
| AC-011.4 | `src/web/ui/contrast.test.ts`, `tests/browser/ready.spec.ts`, `tests/browser/look.spec.ts` | |
| AC-011.5 | `tests/browser/sorting*.spec.ts`, `tests/browser/look.spec.ts` | |
| AC-011.6 | `scripts/check-look.test.ts`, `tests/browser/look-access.spec.ts` | |
| AC-011.7 | `tests/browser/look-access.spec.ts`, `tests/browser/look.spec.ts` | |
| AC-011.8 | `tests/browser/look-hard-cases.spec.ts` | |
| AC-011.9 | whole browser suite, `tests/browser/look-access.spec.ts` | |
| AC-011.10 | `src/web/data/theme.test.ts`, `tests/browser/theme.spec.ts` | |
| AC-011.11 | `src/web/ui/contrast.test.ts`, `tests/browser/look.spec.ts`, `tests/browser/look-access.spec.ts` | |
| AC-011.12 | `scripts/check-look.test.ts`, `src/web/ui/contrast.test.ts`, `tests/browser/look.spec.ts` | |

Output of `bash scripts/check.sh`:

## Owner approvals of the look

| Milestone | Pictures | Owner's answer | Date |
|---|---|---|---|
| 1. Menu and tokens | `test-results/look-compare/menu-phone.png`, `menu-desktop.png`, `ready-empty-phone.png`, `ready-empty-desktop.png` at 9330b41 | "Go": approved, with the darker quiet grey (D-129) and "selected" for place tiles (D-130). To fix in task 7: no "0" badge on Unsorted, no resize grip on the catch box | 2026-12-17 |
| 2. Ready | `test-results/look-compare/ready-phone.png`, `ready-desktop.png`, `ready-empty-*.png`, `menu-no-badge-*.png` at 64ebe87 | "Go": approved, with due and overdue dates as the picture's dark tag (D-132). To fix next: on a phone, "What's next for…?" covers "Not this week" | 2026-12-17 |
| 3. Sorting | `test-results/look-compare/sorting-phone.png`, `sorting-desktop.png`, `ready-*.png` at d5b353c | "Go": approved. The random browser failures (offline time zone, offline sign-in, reset start, whole journey) happen on main too and are fixed separately on main first | 2026-12-17 |
| 4. Screenshot baselines | The 20 pictures in `tests/browser/look-baselines/`: Ready, sorting, Unsorted, Settings and sign in, on a phone and a desktop, in light and dark, made at c66ca51 and shown as two sheets | "Go": approved as they are | 2026-12-17 |

## Device checks

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-011.1 | Phone, touch | | | |
| AC-011.1 | Desktop, keyboard and mouse | | | |
| AC-011.2 | Desktop, keyboard and mouse | | | |
| AC-011.3 | Phone, touch | | | |
| AC-011.4 | Phone, touch | | | |
| AC-011.4 | Desktop, keyboard and mouse | | | |
| AC-011.5 | Phone, touch | | | |
| AC-011.5 | Desktop, keyboard and mouse | | | |
| AC-011.6 | Phone, touch | | | |
| AC-011.6 | Desktop, keyboard and mouse | | | |
| AC-011.7 | Phone, touch | | | |
| AC-011.7 | Desktop, keyboard and mouse | | | |
| AC-011.8 | Phone, touch | | | |
| AC-011.8 | Desktop, keyboard and mouse | | | |
| AC-011.10 | Phone, touch | | | |
| AC-011.10 | Desktop, keyboard and mouse | | | |
| AC-011.11 | Phone, touch | | | |
| AC-011.11 | Desktop, keyboard and mouse | | | |

## Still works

## Independent review

## For the owner to try

## Not verified
