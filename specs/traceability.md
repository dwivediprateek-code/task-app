# Traceability

Every requirement reaches a test, and every test traces back to a requirement. `Test` is filled in as each feature is validated.

| Requirement | Feature | Acceptance criterion | Test | Status |
|---|---|---|---|---|
| R-001 Accounts: sign up, in and out, sessions | 001-catch-thoughts | AC-001.1 to AC-001.3, AC-001.11 | `tests/server/accounts.test.ts`, `tests/server/session-routes.test.ts`, `tests/browser/accounts.spec.ts`, `tests/browser/settings.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-001 Accounts: password change, pause, reset link | 007-account-safety | AC-007.1 to AC-007.4 | | Draft |
| R-002 Accounts are private | 001-catch-thoughts, 002-sort-into-ready, then every feature | AC-001.4, AC-001.12, AC-002.12 | `tests/server/account-separation.test.ts`, `tests/server/every-route.test.ts`, `tests/server/task-routes.test.ts`, `tests/server/sort-routes.test.ts`, `tests/server/other-list-routes.test.ts`, `tests/server/edit-task.test.ts`, `tests/browser/other-account.spec.ts`, `tests/browser/sorting-trouble.spec.ts`, `tests/server/project-routes.test.ts`, `tests/server/account-separation.test.ts`, `tests/server/database-rules.test.ts` | Validated for 001, 002, 003 and 004 |
| R-003 Catch a thought, connected | 001-catch-thoughts | AC-001.5 to AC-001.7, AC-001.11 | `src/shared/split-thought.test.ts`, `src/web/data/unsaved-thoughts.test.ts`, `tests/browser/thoughts.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-003 Catch a thought, offline | 010-offline-and-home-screen | AC-010.1 to AC-010.3 | | Draft |
| R-004 Places: the five defaults | 001-catch-thoughts | AC-001.1 | `src/shared/default-places.test.ts`, `tests/server/accounts.test.ts` | Validated |
| R-004 Places: changing them | 009-places-and-settings | AC-009.1 to AC-009.3 | | Draft |
| R-005 Sort: first step, place, skip, undo | 002-sort-into-ready | AC-002.1 to AC-002.6 | `src/shared/sort-card.test.ts`, `src/web/data/sort-session.test.ts`, `tests/server/sort-routes.test.ts`, `tests/browser/sorting.spec.ts`, `tests/browser/sorting-leaving.spec.ts`, `tests/browser/sorting-trouble.spec.ts` | Validated |
| R-005 Sort: someone else, later, done, delete | 003-other-lists | AC-003.1 to AC-003.3 | `src/web/data/sort-session.test.ts`, `tests/server/other-list-routes.test.ts`, `tests/browser/sorting-other.spec.ts` | Validated |
| R-005 Sort: project | 004-projects | AC-004.4 | `src/shared/projects.test.ts`, `src/web/data/sort-session.test.ts`, `tests/server/sort-routes.test.ts`, `tests/server/project-routes.test.ts`, `tests/browser/projects.spec.ts` | Validated |
| R-005 Sort: dates | 005-dates | AC-005.2 | `src/web/data/date-draft.test.ts`, `src/web/data/sort-session.test.ts`, `tests/server/dates.test.ts`, `tests/browser/sorting-dates.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-006 Ready | 002-sort-into-ready | AC-002.7 to AC-002.11 | `src/shared/ready.test.ts`, `src/web/data/tick-list.test.ts`, `tests/server/sort-routes.test.ts`, `tests/browser/ready.spec.ts`, `tests/browser/ready-ticks.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-006 Ready: reopen from Done | 003-other-lists | AC-003.6 | `tests/server/move-between-lists.test.ts`, `tests/browser/done.spec.ts`, `tests/browser/task-page.spec.ts` | Validated |
| R-006 Ready: project on a task, "What's next for…?", stuck project when nothing is ready | 004-projects | AC-004.2, AC-004.6, AC-004.7 | `src/web/data/whats-next.test.ts`, `src/web/data/tick-list.test.ts`, `tests/browser/whats-next.spec.ts`, `tests/browser/ready-empty.spec.ts`, `tests/browser/projects.spec.ts` | Validated |
| R-006 Ready: due order and words | 005-dates | AC-005.1 | `src/shared/dates.test.ts`, `src/shared/ready.test.ts`, `tests/server/dates.test.ts`, `tests/browser/ready-dates.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-007 Projects: coming back tasks, and dates inside a Later project | 005-dates | AC-005.9, AC-005.10 | `src/shared/projects.test.ts`, `tests/server/dates.test.ts`, `tests/browser/project-dates.spec.ts` | Validated |
| R-007 Projects | 004-projects | AC-004.1 to AC-004.3, AC-004.5, AC-004.8 to AC-004.12 | `src/shared/projects.test.ts`, `tests/server/project-routes.test.ts`, `tests/server/take-turn.test.ts`, `tests/browser/projects.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-008 With others, Later, Done, Trash | 003-other-lists | AC-003.4 to AC-003.8 | `tests/server/list-routes.test.ts`, `tests/server/move-between-lists.test.ts`, `tests/browser/with-others.spec.ts`, `tests/browser/later.spec.ts`, `tests/browser/done.spec.ts`, `tests/browser/trash.spec.ts`, `tests/browser/task-page.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-008 Lists: projects in Later, Done and Trash, and a task's project | 004-projects | AC-004.8 to AC-004.11 | `tests/server/project-routes.test.ts`, `tests/browser/projects.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-008 Lists: dates in With others, Later, Done, Trash and on a task | 005-dates | AC-005.5, AC-005.6, AC-005.8 | `tests/server/dates.test.ts`, `src/web/data/sort-session.test.ts`, `tests/browser/coming-back.spec.ts`, `tests/browser/task-dates.spec.ts`, `tests/browser/whole-journey.spec.ts` | Validated |
| R-009 Dates | 005-dates | AC-005.1 to AC-005.12 | `src/shared/dates.test.ts`, `tests/server/dates.test.ts`, `tests/server/database-rules.test.ts`, `tests/server/account-separation.test.ts`, `tests/server/logs.test.ts`, the five browser specs listed above, `tests/browser/midnight-travel.spec.ts` | Validated |
| R-009 Dates: changing the time zone | 009-places-and-settings | AC-009.4 | | Draft |
| R-005 Sort: inside a weekly reset | 006-weekly-reset | AC-006.3 | | Approved |
| R-006 Ready: the reset line | 006-weekly-reset | AC-006.9 | | Approved |
| R-010 Weekly reset | 006-weekly-reset | AC-006.1 to AC-006.9, AC-006.11 to AC-006.15 | | Approved |
| R-010 Weekly reset: changing reset day | 009-places-and-settings | AC-009.5 | | Draft |
| R-011 Both devices, shortcuts, staying up to date | 001-catch-thoughts, 002-sort-into-ready, then every feature | AC-001.8, AC-001.9, AC-002.11, AC-002.13 | `tests/browser/keeping-up.spec.ts`, `tests/browser/shortcuts.spec.ts`, `tests/browser/ready.spec.ts`, `tests/browser/later.spec.ts`, `tests/browser/whole-journey.spec.ts`, `tests/server/edit-task.test.ts` | Validated for 001, 002, 003 and 004 |
| R-011 Offline reading, Home Screen | 010-offline-and-home-screen | AC-010.4, AC-010.5 | | Draft |
| N-001 Speed | 001-catch-thoughts, 002-sort-into-ready, 004-projects | AC-001.5, AC-002.10, and Ready with 2,000 steps over 100 projects | `tests/browser/whole-journey.spec.ts` (2,000 thoughts, 2,000 Ready tasks, 2,000 dated Ready tasks, 2,000 steps over 100 projects) | Validated for 001, 002, 004 and 005; the desktop is slightly over 1 second, and was after 002 too |
| N-002 Access | Every feature with a screen | Accessibility check in every browser test | `tests/browser/app-test.ts` used by every browser test | Validated for 001, 002, 003, 004 and 005 |
| N-003 Connection | 001-catch-thoughts, 008-everyday-running | AC-001.10, AC-008.1 | `src/server/http/own-address.test.ts`, `tests/server/session-routes.test.ts`, `tests/server/build-server.test.ts`, `tests/server/main.test.ts` | Validated for 001 |
| N-004 Running | 008-everyday-running | AC-008.2 | | Draft |
| N-005 Movable | 008-everyday-running | AC-008.5 | | Draft |
| N-006 Browsers | Every feature with a screen | Browser tests, and the owner's own phone | `playwright.config.ts` (four projects) | Validated for 001, 002, 003, 004 and 005 on the test set-ups; a real phone is still the owner's to try |
| N-007 Changes keep data | 008-everyday-running | AC-008.3, AC-008.4 | | Draft |
| Success measure in Settings | 006-weekly-reset | AC-006.10 | | Approved |
| Remove an account, by command ([permissions](product/permissions.md)) | 007-account-safety | AC-007.5 | | Draft |
| Parked duties in D-029 | Deferred | | | Deferred, before anyone else's account |
