# Glossary

One name per thing, everywhere. The meanings are in the [product spec](product/spec.md#words). This adds the spelling in code.

| In the app and specs | Code and API | Database | Don't use |
|---|---|---|---|
| Task | `Task` | `tasks` | item, todo, card |
| Loose end, in Unsorted | `state: "unsorted"` | `unsorted` | inbox, backlog |
| Ready | `"ready"` | `ready` | active, open, today |
| With others | `"with_others"` | `with_others` | delegated, blocked, pending |
| Later | `"later"` | `later` | snoozed, maybe, archive |
| Done | `"done"` | `done` | complete, closed |
| Trash | `"trashed"` | `trashed` | deleted, removed |
| Place | `Place` | `places` | context, tag, label, location |
| Project | `Project`: `active`, `later`, `finished`, `trashed` | `projects` | goal, list, folder |
| Stuck | `isStuck()` | never stored | stalled |
| Step | `Task` with a `projectId` | `tasks.project_id` | subtask, action item |
| What's next? | `whatsNext` | never stored | review, follow-up |
| First step | `words` | `words` | title, name, action |
| With whom | `withWhom` | `with_whom` | assignee, owner |
| Handed over on | `handedOverOn` | `handed_over_on` | |
| Due | `dueOn` | `due_on` | deadline |
| Bring back on | `bringBackOn` | `bring_back_on` | defer, snooze, start date |
| Coming back | `comingBack`, `coming_back` | never stored | snoozed, deferred |
| Ready since | `readySince` | `ready_since` | |
| Today | `request.today`, `todayOn` | never stored | current day, now |
| Change ID | `changeId` | `last_change_id` | version, revision |
| Tick, done | `finishTask()` | `done_at` | complete, check |
| Skip | `skip()` | never stored | snooze, defer |
| Catch | `catchThought()` | | capture, collect, quick add |
| Sort, File it | `sortTask()` | | process, triage |
| Weekly reset | `Reset` | `resets` | review |
| Reset week | `resetWeek`, `weekStartsOn` | `week_starts_on` | |
| Reset day change | `ResetDayChange`, `resetSchedule` | `reset_day_changes` | |
| Stretched week | `stretchedFrom` | `stretched_from` | |
| Last look | `lastLookedAt` | `last_looked_at` | viewed, seen |
| First week | `firstWeek`, `firstWeekStartsOn` | `first_week_starts_on` | |
| Account | `Account` | `accounts` | user, member |
| Session | `Session` | `sessions` | login, token |
| Reset link | `PasswordLink` | `password_links` | reset (that's the weekly reset), token |
| Failed try | `FailedTry` | `failed_tries` | attempt, lockout |
| Pause | `paused` | never stored | lock, ban |
| Unsent thought | `UnsavedThoughts` | kept in the browser's own storage, for one account, until sent or discarded (feature 010) | queue, outbox |
| Saved copy | `savedCopies`, `keptKeys` | the browser's own database, labelled with one account (feature 010) | cache, snapshot |
| Offline line | `OfflineLine` | never stored | banner, stale notice |
| Light or dark | `Theme`, `themeKey` | `localStorage["taskapp-theme"]`, per device (feature 011) | appearance, colour scheme |
| App version | `appVersion`, `taskapp-version` header | the app's files on the device, one whole version at a time | build, release (that's the live copy) |
| Own address | `isOwnAddress` | | origin, allowlist |
| Live copy | `live` | never stored | production, prod, real app |
| Preview copy | `preview` | never stored | dev, demo |
| Live link | `live-link.sh` | never stored | production link |
| Release | `releases/<sha>` | never stored | build, deploy |
| Database copy | `.dump` | never stored | snapshot |

`Task` covers every state, so "loose end" never becomes its own type or table.
Names ending in `On` are days. Names ending in `At` are moments.

Some words are ruled out by D-024. `scripts/check-words.ts` finds them. It stores only scrambled forms, so the list itself gives nothing away.
