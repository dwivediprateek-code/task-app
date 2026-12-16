# Product spec: Task app (working name)

Status: Frozen
Version: v1
Frozen on: 2026-12-13

`Status:` is Draft, In review or Frozen. Only the owner freezes it, and scripts/spec-gate.sh reads that line.

## One-page summary

**Problem.** People's to-do lists go stale. Thoughts go in, nothing gets decided, and they stop trusting the list.

**Who it's for.** Someone who has tried several to-do apps and gave up. In version 1 the first user is the owner.

**The idea.** Catch every thought in one place, sort each into a clear first step, work from the place you're in, and reset once a week.

**Version 1.** Accounts, catching, sorting, Ready by place, Projects, With others, Later, dates, weekly reset, on phone and desktop. It runs on the owner's computer, for devices on the owner's private network.

**Success.** The owner finishes a weekly reset in 4 of the first 6 weeks of use, by 28 February 2027.

Related: [journeys](journeys.md), [screens](screens.md), [data model](data-model.md), [permissions](permissions.md), [designs](design/). If a design and this spec disagree, this spec wins.

## Words

| Word | Meaning |
|---|---|
| Loose end | Something caught and not sorted yet. Lives in Unsorted |
| Task | Anything caught, whatever its state |
| Ready | Can be done now |
| With others | Someone else has it. Their name is plain text, not an account |
| Later | Not now. No promise |
| Place | Where a task can be done. Each has a colour |
| Project | An outcome that needs more than one task |
| Stuck | An active project with nothing moving it. Exact rule in R-007 |
| Weekly reset | The five guided steps in R-010 |

The product never names or hints at the method that inspired it (D-024).

## Requirements

### R-001 Accounts

- **Requirement:** a person can create an account with email and password, sign in, sign out and change their password.
- **Why:** D-018, D-027, D-033
- **Rules and limits:**
  - Anyone who can reach the app may sign up. Only devices on the private network can reach it.
  - Email is unique, ignoring case and surrounding spaces. It isn't verified, and the app sends no email.
  - Password: 10 to 128 characters. Stored only as a salted slow hash.
  - A session lasts 30 days from last use. Changing the password ends all other sessions.
  - After 10 failed tries for one email in 15 minutes, sign-in for that email pauses for 15 minutes, then the count starts again. People already signed in aren't affected. Wrong current passwords when changing the password have the same limit, counted separately for each account (D-087). Someone on the private network could use this to block an email on purpose, which is accepted for now.
  - Forgotten password: someone with access to the computer runs one command, which prints a link that can set one new password, within 1 hour. Opening it doesn't use it up. Setting the new password signs them in, ends all earlier sessions and ends any pause. Only the newest link works, and a password change cancels it (D-087). The sign-in page says "Ask whoever runs this app for a reset link".
  - A new account gets the five default places (R-004) and an empty Unsorted.
- **Edge cases:** signing up with a used email says so and offers sign-in. A wrong email and a wrong password give the same message.

### R-002 Accounts are private

- **Requirement:** a person can only read or change their own records, on every route.
- **Why:** D-018, D-027
- **Rules and limits:**
  - Every record carries its account. The database enforces this as well as the code.
  - Asking for someone else's record gives the same "not found" as a record that doesn't exist.
  - Automated tests try to reach every route's records from a second account.
- **Known limit:** whoever runs the computer can read the database. The sign-up page says this.

### R-003 Catch a thought

- **Requirement:** from any main screen, a person can type a thought, press Enter, and see it counted in Unsorted.
- **Why:** D-017, D-035
- **Rules and limits:**
  - The box is on every screen except sign-in, sign-up and choosing a new password, and sorting and the weekly reset on a phone.
  - 1 to 500 characters. Blank input does nothing. If the text has several lines, the first that isn't blank becomes the thought and the rest its note. Anything past 500 characters on that line also goes to the note. If the note would pass its limit in R-008, nothing is added and the text stays in the box (D-052).
  - The box clears and keeps focus, so several thoughts can be added in a row.
  - Offline: it's saved on the device, counted, and marked "Waiting to send". It's sent when the app is next open and connected. iPhones can't send it while the app is closed.
  - Each thought gets its ID on the device, so sending it twice never creates two.
- **Edge cases:** signing out with unsent thoughts asks first: "Stay signed in" or "Sign out and discard". They aren't kept, because the device may be shared. If the session has expired, thoughts wait on the device until the same account signs in. A different account never sees or sends them. Sign-in, sign-up and new-password pages say how many are waiting, and that another account discards them (D-106, D-115). Signing out needs a connection (D-107).

### R-004 Places

- **Requirement:** a person can add, rename, recolour, reorder and delete places.
- **Why:** D-026, D-038
- **Rules and limits:**
  - Defaults, in order: Computer, Calls, Errands, Home, Anywhere.
  - 1 to 8 places. Names are 1 to 20 characters and unique within the account, ignoring case.
  - Eight fixed colours. Two places can't share one.
  - "Anywhere" can't be renamed or deleted. Deleting another place moves its tasks to Anywhere, after saying how many.
  - Places are changed in Settings. A new place goes at the end with the first free colour. Choosing a colour another place has swaps the two. Places move by dragging, or by "Move up" and "Move down" (D-097).

### R-005 Sort a loose end

- **Requirement:** a person sorts loose ends one at a time, oldest first, by filling in one card and pressing "File it".
- **Why:** D-039
- **The card:**
  - **First step** ("What you're waiting for" when someone else has it): starts with the original words, selected and ready to replace. On a phone they're selected when tapped, so the keyboard doesn't cover the places (D-060). Required, 1 to 500 characters.
  - **Who:** Me (chosen to start with) or Someone else. Someone else swaps Place for a name, required, 1 to 60 characters.
  - **Place:** the person's places as coloured buttons. Required for Me. Nothing is chosen to start with.
  - **Project:** None (to start with), an existing active project, or a new one, whose name starts as the first 120 characters of the original words.
  - **Dates:** closed behind "Add a date". Opens the dates in R-009. "Bring back on" is offered only for Me.
- **The buttons:** "File it" makes the task Ready, or With others if someone else has it. "Keep for later", "Delete" and "Already done" work at any time, without filling in the card.
- **Rules and limits:**
  - So the quickest path is one tap on a place, then "File it".
  - If something required is missing, "File it" says what, next to the field, and moves there.
  - "Keep for later" keeps whatever is filled in except a name. "Already done" keeps everything filled in. "Delete" ignores the card and puts the original in Trash. If the first step was emptied, the first two use the original words.
  - Switching between Me and Someone else keeps what was typed on both sides until a button is pressed. Only the chosen side is saved. If that drops a "Bring back on" date, the card says so before filing.
  - Nothing is saved until a button is pressed, then everything on the card is saved together. A new project is created only then, so a card that isn't filed leaves no empty project.
  - If the words were changed, the original words are kept at the start of the note. If that would pass the note's limit in R-008, nothing is saved and the card offers the original words back (D-060).
  - If the loose end has a note, the card shows it behind "Note", to read only (D-060).
  - "Skip" leaves it in Unsorted and shows the next. Skipped ones return when sorting is next opened, still oldest first.
  - Leaving or skipping a changed card asks first: keep editing or discard.
  - After each one, "Undo" is offered on that device until the next one is finished or sorting is closed. If the task has since changed elsewhere, undo says so and does nothing. It works for all four buttons, and puts the loose end back exactly as it was: original words, original note, no project or dates, and out of Trash if it was deleted. A project created by that card is removed for good if nothing else is in it and it hasn't changed since (D-070). The card opens again as it was filled in (D-060).
  - Ends with "All sorted" and a link to Ready, or with the number skipped. Opening sorting with nothing to sort shows "All sorted" too. Inside a weekly reset this ending is replaced by step 1's own (R-010).
  - Desktop: Tab moves through the fields, 1 to 8 chooses a place when not typing, and Ctrl or Cmd with Enter files it.
- **Edge cases:** if it was already sorted on another device, say so and move on. Sorting needs a connection. If saving fails, the card stays filled in.

### R-006 Ready

- **Requirement:** Ready shows every Ready task, grouped by place, and is the first screen after sign-in.
- **Why:** D-026
- **Rules and limits:**
  - Each task shows its words, then its project, then its due state if it has one.
  - Order within a place: overdue, due today, due later by date, then no due date. Ties go to whichever became Ready first.
  - Places with nothing ready are hidden. Places keep the person's order. On a phone, a closed place says what in it is overdue or due today (D-076).
  - Desktop: side-by-side columns, scrolling sideways past five. Phone: stacked bands with counts. One is open at a time, starting with the last one opened on that device. If the device has forgotten, or that place is hidden, the first opens.
  - Ticking marks it done. It stays visible, struck through, for 5 seconds with "Undo", then goes. The 5 seconds wait while the keyboard focus or mouse pointer is on "Undo" (D-061). After that it can be reopened from Done, as Ready. It asks for a place if it has none, and any name is dropped.
  - If that leaves its project stuck, the app asks "What's next for (project)?" with a box and the places, which add a Ready task to the project. It also offers "Project finished", which follows the finishing rule in R-007, and "Not now". It asks only if Ready is still open when the 5 seconds end (D-070).
- **Edge cases:** nothing ready shows a message and the most useful next move: sort loose ends if any, otherwise a stuck project, otherwise add a thought.

### R-007 Projects

- **Requirement:** a person can create, edit, finish, reopen, move to Later and delete projects, and see which are stuck.
- **Why:** D-034
- **Rules and limits:**
  - Name 1 to 120 characters. Optional "Done when" of up to 300.
  - States: active, later, finished, trashed.
  - A task belongs to one project or none. "Add a step" makes a Ready task and asks for a place. Steps have no enforced order.
  - **Stuck** means the project is active, and has no Ready task, no With others task and no task waiting for a "bring back" date.
  - Finishing while any task is Ready, With others or Later asks whether to mark them all done or keep them without a project. Finished projects are listed in Done. A finished project holds no unfinished tasks, so one that is reopened or restored comes back without a project, and the app says so (D-070).
  - Moving a project to Later keeps its tasks but hides them from Ready, With others, coming dates and the weekly reset. Making it active brings them back as they were.
  - Deleting a project asks whether its tasks go too or stay without a project.
- **Edge cases:** two projects may share a name.

### R-008 With others, Later, Done and Trash

- **Requirement:** a person can see each of these lists and move a task to any other state.
- **Why:** D-013, D-017
- **Rules and limits:**
  - With others shows the name and the date it was handed over, longest wait first. Actions: it's done, take it back (becomes Ready and asks for a place), edit.
  - Later shows tasks and projects, newest first, with any due date. Tasks inside a Later project show only within it. Actions: make ready (a task asks for a place if it has none, a project becomes active), edit, delete.
  - Done shows tasks and finished projects from the last 90 days, newest first. Older ones are kept and can be found by search in a later version.
  - Trash keeps items for 30 days, then deletes them for good. Restoring returns an item to the state it had. A project brings back the tasks deleted with it. If a task's project is in Trash or gone, it returns without one. If its place is gone, it goes to Anywhere. Either way the app says so.
  - Opening a task shows its words, note, place, project, dates and state, all editable. Notes hold up to 10,000 characters of plain text, and web addresses in them are clickable.

### R-009 Dates

- **Requirement:** a task can have a due date, a "bring back on" date, or both.
- **Why:** D-017
- **Rules and limits:**
  - Dates are days without a time, in the account's time zone. The zone is set from the browser at sign-up and can be changed in Settings. A change keeps every saved date and moves only "today". Settings offers this device's zone when it differs (D-098).
  - **Due** never hides a task. It shows "due today", "due Friday" or "overdue since 4 Dec".
  - **Bring back on** hides a Ready task until that day starts, then it appears in Ready.
  - It also works for Later: on that day the task becomes a loose end again, to be sorted afresh. Its note says the due date and project it had (D-075). With others tasks can't have one.
  - A Later task inside a Later project waits until that project is active (D-076).
  - "Make ready" and "Reopen" drop a bring back date that is still ahead, and say so (D-076).
  - Bring back must be in the future, and no later than the due date, if that is today or still ahead. Moving a due date to before the bring back date removes the bring back date and says so.
  - Hidden tasks are listed under "Coming back", by date, where they can be opened and edited. Later tasks with a date are listed there too, and stay in Later (D-076).
- **Edge cases:** if the computer was off on the day, the task appears as soon as it's back on. There are no repeating tasks in version 1.

### R-010 Weekly reset

- **Requirement:** a person can finish a five-step reset, stop part way, and carry on from another device.
- **Why:** D-026, D-030, D-036
- **Steps:**
  1. **Sort every loose end.** Uses the card in R-005. Clear when Unsorted is empty. If some were skipped, it offers "Sort the rest", which brings the skipped ones straight back, or "Skip this step". There is no link out to Ready here.
  2. **Look at last week and next week.** Shows tasks done in the last 7 days, and those overdue, or due or coming back in the next 7, including Later ones. Both run from today to the same weekday, so nothing falls between two resets (D-082). Clear on "Looks right".
  3. **Give every project a next step.** Shows each stuck project: add a step (words and a place), hand it to someone (what you're waiting for and a name, which makes a With others task), move to Later, or finish it. One can be left for the end (D-082). Clear when none are stuck.
  4. **Chase what's with others.** Shows everything handed over at least 7 days ago: still waiting, done, or take it back, which asks for a place. The last two change the task straight away. Still waiting changes nothing, so it's asked again next time. Clear when each has an answer.
  5. **Look through Later.** Shows up to 10 tasks and projects, those looked at longest ago first, with never looked at before all others: keep, make ready or delete. Keep records today as the last look, and so does putting something in Later, so different ones come up next time. Something put in Later during a reset isn't asked about in it. The 10 are chosen when the step opens (D-082). Clear when each has an answer.
- **Rules and limits:**
  - A reset starts only when the person presses "Start" on the Weekly reset screen, on any day. Opening the screen starts nothing.
  - Steps go in order. When a step clears, the next one shows by itself. One with nothing to show is cleared automatically and says so.
  - Any step can be skipped, and the reset moves on to the next. It ends when all five are clear. If any were skipped, it offers them once more first: "Do them now" or "End without counting" (D-081). It's counted only if all five are clear.
  - Progress is saved on the server after every answer. A cleared step stays cleared, even if something new is added.
  - If an answer in step 4 or 5 leaves a project stuck, the app asks "What's next for (project)?" as in R-006. "Not now" doesn't stop the reset from counting (D-082).
  - An unfinished reset can be resumed for 7 days from its start. After that, or after one ends, the next one started begins from step 1.
  - Reset day is Sunday unless changed in Settings. After a change, the current reset week runs until the new day next comes round, and past weeks keep the dates they had. "Next comes round" is after today, so the week runs 1 to 13 days. A change not yet started can be replaced or cancelled (D-099). A **reset week** starts on reset day and lasts until the next one, in the account's time zone, so a Sunday reset done on Monday still counts for that week.
  - A reset counts for the reset week it ends in. Any number can be done, but one week counts once.
  - Until the current reset week has a counted reset, Ready shows one line: "Time for your weekly reset", or "Carry on with your weekly reset" if one is unfinished. Dismissing it hides it for the rest of that reset week. It first shows on the first reset day after the day of sign-up.

### R-011 Phone and desktop

- **Requirement:** every action in R-001 to R-010 works on both, by touch and by keyboard and mouse.
- **Why:** D-010, D-026, D-120, D-123, D-124 (the look and menu are in [screens](screens.md))
- **Rules and limits:**
  - It can be added to the Home Screen and opens without browser bars. Settings explains how.
  - Layout changes at 720 CSS pixels wide.
  - Light or dark follows the device until the person uses the sun and moon switch beside the catch box. The choice is kept on each device, like the shortcut switch (D-123, D-124).
  - Shortcuts: N catch, S sort, G followed by R, U, P or L to go to Ready, Unsorted, Projects or Later, W weekly reset, ? for help. They do nothing while typing in a box or while a card has unsaved changes. The ? key opens a list of the shortcuts, which is also in Settings and can switch them off on that device (N-002 needs this, D-051).
  - Offline, lists show the last loaded version as read-only, with "As of 10:42". Only catching works offline. That saved copy is removed on sign-out, when the session ends, when another account signs in, and after 30 days (D-109). An update switches the whole app at once, never mid-typing (D-108, ADR 0010).
  - If two devices change the same task, only the fields that were changed are sent, and the last save to arrive wins for each. A change of state, with the fields that go with it, counts as one.
  - A device picks up changes from others when it's opened or returned to, and at least every 60 seconds while visible.

## Privacy and data

| Data | Why | Kept |
|---|---|---|
| Email, password hash, time zone, reset day | To sign in and work out days | Until the account is removed |
| Tasks, projects, places, notes | The product | Until deleted, plus 30 days in Trash |
| Reset starts, steps and finishes | Resuming, and the success measure | Until the account is removed |
| Unsent thoughts, on the device | Catching offline (R-003) | Until sent, removed, or discarded by signing out or by another account signing in (D-106, D-113) |
| Saved copies of screens, on the device | Reading offline (R-011) | Until sign-out, the session ends, another account signs in, or 30 days (D-109) |
| Sign-in sessions | Security | 30 days from last use |
| Failed attempts, without a readable email, and reset links | Security | Deleted within a day (D-087) |

Nothing goes to another company: no analytics, ads, AI or outside fonts. Logs never contain task words, notes or passwords.

## Non-functional requirements

- **N-001 Speed:** with 2,000 tasks, Ready shows within 1 second on the owner's phone over the private network. A caught thought is confirmed within 200 ms.
- **N-002 Access:** WCAG 2.2 AA. Touch targets are at least 44 by 44 pixels. Colour is never the only signal.
- **N-003 Connection:** HTTPS only, through Tailscale. The app itself listens only on the computer. Other apps' Tailscale links stay as they are.
- **N-004 Running:** it starts with the computer and restarts itself if it crashes.
- **N-005 Movable:** nothing depends on this computer in particular. Settings come from configuration, so it can move to a hosted server without changing product code.
- **N-006 Browsers:** the latest two major versions of Safari on iPhone, and of Chrome, Firefox, Edge and Safari on desktop, plus Chrome on Android.
- **N-007 Changes:** a database change never loses data. A copy of the database is taken before each one.

## Success metrics

The owner finishes a counted reset in at least 4 of the first 6 weeks, by 28 February 2027. Week 1 is the reset week in which the owner sorts their first loose end, so use has to start by mid-January. Settings shows "Resets finished: 4 of the last 6 weeks", worked out from saved resets. It counts only weeks since week 1, so it may say "2 of 3 weeks" early on.

## Out of scope for v1

Connections to other apps or email, shared projects and teams, AI, payments, calendar sync, repeating tasks, search, attachments, native apps, notifications outside the app, dark mode, other languages.

### Parked until someone else's data is stored (D-029)

Hosting elsewhere, scheduled backups with a tested restore, export, self-service account removal, email sending and verification, a privacy policy and terms, support, monitoring and legal advice on the name. **None of these can wait past the first account belonging to someone other than the owner.**
