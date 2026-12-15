# Risks and debt

| # | Risk | Chance | Harm | What we do | Look again |
|---|---|---|---|---|---|
| 1 | **The disk fails and every task is lost** | Low | Severe | Accepted by the owner (D-042). The copy made before each database change is on the same disk, so it doesn't help here | Before anyone else's data, or any time |
| 2 | **Real use starts too late for the success measure** | Medium | High | Ordered so the weekly reset comes before extras. See the dates in the [roadmap](roadmap.md). After 007 on 15 December, 008 still fits before 16 January | After feature 008 |
| 3 | One account sees another's tasks | Low | Severe | Enforced in the database and the code, and tested on every route | Every feature |
| 4 | We write our own sign-in and get it wrong | Low | High | Small, uses only standard parts, and got independent reviews for 001 and 007 (ADR 0005) | Any change to sign-in, reset links or removal |
| 5 | The app upsets your other apps on this computer | Low | High | Own ports, containers, cookies and link, and no settings that act on the whole computer name | When adding another app or changing a link (001 and 008 checked) |
| 6 | Your other apps can receive this app's sign-in cookie, because they share a computer name | Certain, low harm | Low now | Fine while every app is yours | Must change before anyone else's data |
| 7 | iPhone clears unsent thoughts | Low | Medium | Home Screen install, and a "Waiting to send" mark | Feature 010 |
| 8 | Real Safari behaves differently from the test version | Medium | Medium | The owner tries each feature on a real iPhone | Every feature |
| 9 | The weekly reset feels like homework | Medium | High | Limits in R-010, and the success measure shows it early | Four weeks into real use |
| 10 | A lost-answer tick retry re-ticks a task another device just undid | Low | Low | Accepted in the design: only undo is protected by `undoes`, and a retry carries this device's change ID | If ticks and undos start racing in real use |
| 11 | Ready draws 2,000 tasks in about 1.1 seconds on a desktop, just over the 1-second target | Certain today, at that size | Low now | Measured in every check; the same without projects, so 004 didn't add it | When lists get longer, or if real use feels slow |
| 12 | Firefox's screen reader path crashes inside the accessibility checker when a section is named by `aria-labelledby` pointing at its heading, and axe-core crashes the Playwright Firefox page on `/reset/step` | Certain for that markup | Medium: a confusing check failure | The two new sections use `aria-label` instead; axe is skipped on `/reset/step` in Playwright Firefox only, while size and overflow checks still run there and axe runs on the other three set-ups | Before adding a new named section (007, 008) |
| 13 | **A Later task changes by itself when its day comes, so a bug could lose its place, project or dates without anyone pressing anything** | Low | Medium | One function does it, inside the account's lock; the tests count every other task before and after, and the note line says what the task lost | If bring-back code changes, or before real use |
| 14 | The 005 date-line browser tests fail when the computer's local day is ahead of UTC for a few hours after local midnight (before UTC midnight) | Certain in that window | Low: check fails on older tests, nothing a person sees | Run `TZ=UTC bash scripts/check.sh` in that window; the product uses the account's day and is not affected | Fix the two 005 tests to pick zones against UTC as well as the local day |
| 15 | A live update or restore damages real tasks | Low | Severe | Stop the app before copying, check each copy by restoring it into a throwaway database, restore on any failure, keep the last 10 owner-only copies and the previous release; every update path is tested on `test_` databases before touching live | Before changing how releases or copies work |
| 16 | A later change to `livectl` or the systemd unit does not reach the installed live copy through `livectl update` | Medium | Low: start, stop, logs or boot settings can drift from the tested release | Update the installed `livectl` and unit alongside a release that changes them, and test both on a temporary live root first | Before changing `scripts/live.sh` or `taskapp-live.service.in` |
| 17 | Replacing a waiting reset day change on or after the seventh day of a stretched week starts a new week that day, so a reset already done that morning no longer covers it and the reminder shows again | Low: needs two changes in one week | Low | As designed in D-099: dropping the waiting change keeps every week 1 to 13 days. The Settings words say the new dates | If the owner changes reset day more than once in a week |
| 18 | Safari names some time zones by their old names (Asia/Calcutta) where Chrome and Firefox use one name, so the zone list in Safari can show the account's zone twice under two names | Certain in Safari for those zones | Low: the right one is chosen, and the device-zone button compares by clock | Accepted. The same clock counts as the same zone | If a zone shows the wrong day |
| 19 | ~~The 001 shortcut test (G then a letter) fails now and then~~ Closed 2026-12-16 | Was about 1 in 20 | Low | Cause: the G memory was reset when the key listener re-subscribed on a page change, so a G pressed just as a page appeared was forgotten. Fixed by keeping it in a ref; 320 of 320 runs passed after | No |
| 20 | The GitHub check gets slower with every feature: about an hour after 009, because GitHub's free machine runs the browser tests one at a time. The private repository gets 2,000 free minutes a month, so about 30 pushes | Certain | Low: a check that runs out of time or minutes says nothing about the app | Limit raised from 60 to 90 minutes on 2026-12-16. The full check on this computer still runs before every merge | After 010, or if a run nears 90 minutes: split the browser tests across parallel jobs |

## Debt taken on purpose

| Debt | Cost if left | Pay by |
|---|---|---|
| Node 22 stops getting security fixes on 30 April 2027 | Unfixed security holes, shared with your other apps on this computer | March 2027 |
| TypeScript stays at 6 until the boundary checker supports 7.1 | Slower checks, nothing a person sees | When it's released |
| No offline catching until feature 010 | A thought added with no connection stays on screen as "Not saved", and is lost if the app closes | Feature 010 |
| Parked duties in D-029 | None can wait past the first account that isn't the owner's | That account |
