# 005 Dates

Status: Validated
Implements: R-005 (dates), R-006 (due order and words), R-007 (a coming back task keeps a project moving), R-008 (dates in lists and on a task), R-009, R-002, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with things that matter on a day, I want due dates and a way to put tasks away until later, so that I see them when they count and not before.

## Screens in this feature

| Screen | Change |
|---|---|
| Sort | "Add a date" opens Due and, only for Me, "Bring back on" |
| Task | Due, and "Bring back on" while it's Ready or Later. Each can be removed |
| Ready | Due words under the task, and due order in each place. A closed place on a phone says what's overdue or due today |
| Coming back | New, in More between Later and Done, with its count. Everything waiting for a day, soonest first |
| Project | A "Coming back" group, and "1 coming back" in the Projects list when nothing is ready or with others |
| With others, Later | Due words, and in Later the day it comes back. Their order doesn't change |

| Days away | Due says | Bring back says |
|---|---|---|
| Past | overdue since 4 Dec | Nothing: its day has come |
| Today | due today | Nothing |
| Tomorrow | due tomorrow | back tomorrow |
| 2 to 6 | due Friday | back Friday |
| 7 or more | due 12 Jan | back 12 Jan |

A date in another calendar year also shows its year.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-005.1 Due in Ready

- **Given** Ready tasks with and without due dates
- **When** I open Ready
- **Then** each place shows overdue, due today, later by date, then none. Ties go to whichever became Ready first
- **And** each dated task says so in the words above, so colour is never the only sign. A due date never hides a task
- **And** on a phone, a closed place with something overdue or due today says so beside its count, such as "1 overdue"

### AC-005.2 Dates while sorting

- **Given** a card
- **When** I open "Add a date"
- **Then** I can set due and, only for Me, "bring back on". Both are saved with the card by "File it", "Keep for later" and "Already done"; "Delete" ignores them
- **And** if switching to Someone else would drop a bring-back date, the card says so before filing. Switching back still has it
- **And** typing a day's number in a date field never chooses a place. A card with a date counts as changed when I skip or leave
- **And** "Undo" reopens the card with the dates I'd set, and the next card starts with none

### AC-005.3 Bring back on, for a Ready task

- **Given** a Ready task with a "bring back on" date
- **When** that day starts in my time zone
- **Then** it appears in Ready, at its place. Until then it isn't in Ready or its counts, and is under "Coming back"
- **And** once its day has come the date has done its job and no longer shows. Removing the date earlier puts the task in Ready at once

### AC-005.4 Bring back on, for a Later task

- **Given** a Later task with a "bring back on" date
- **When** that day starts
- **Then** it's a loose end again, without its place, project or dates, sorted afresh in its old position by age
- **And** the first line of its note says what it lost: "Was due 20 Jan 2027, in project Garden fence". If the note has no room, the note is left as it was
- **And** this happens once, even if the computer was off that day or two devices open together
- **And** before saving, the field says which will happen: back in Ready, or back in Unsorted to sort again

### AC-005.5 Coming back

- **Given** tasks waiting for a day
- **When** I open "Coming back"
- **Then** I see Ready and Later ones, soonest first, each with its words, project, day and where it will return. I can open and edit each one
- **And** a Later one also stays in Later, showing its day
- **And** with none, a failed load and an empty list read as in the other lists

### AC-005.6 Set, change and remove dates

- **Given** a task that is Ready, With others, Later or Done
- **When** I open it
- **Then** I can set, change or remove its due date, past days included. "Bring back on" is offered only for Ready and Later
- **And** if the task moves in a list because of it, keyboard focus isn't lost

### AC-005.7 Dates that clash

- **Given** a bring-back date that is today or earlier, or after a due date that is today or still ahead
- **When** I save it, on the card or on a task
- **Then** it's refused with the reason beside the field, focus moves there, and nothing is saved. An overdue task can still be put away
- **And** moving a due date to before the bring-back date removes the bring-back date and says so before I save
- **And** something that isn't a real day, or a year outside 2000 to 2099, is refused the same way

### AC-005.8 Moving a dated task

- **Given** a task with dates
- **When** it changes state
- **Then** the due date stays with it, except when it returns to Unsorted
- **And** "Make ready" and "Reopen" show it in Ready now, so they drop a bring-back date that's still ahead and say so. Handing it to someone drops it too, and says so
- **And** restoring from Trash brings both dates back. If its bring-back day is still ahead it returns to "Coming back"; if a Later task's day has passed, it returns to Unsorted. The app says which
- **And** Done and Trash never call a task overdue

### AC-005.9 Dates and projects

- **Given** an active project whose only open task is waiting for a day
- **When** I look at Projects, or finish its last Ready task
- **Then** it isn't stuck, says "1 coming back", and "What's next?" isn't asked
- **And** if that task then returns to Unsorted, the project may become stuck, and shows it
- **And** finishing or deleting the project counts coming back tasks among the rest

### AC-005.10 A project in Later

- **Given** a project in Later with dated tasks
- **When** a bring-back day comes
- **Then** nothing appears anywhere until the project is active, and none of its tasks are in "Coming back"
- **And** on "Make active", Ready tasks whose day has passed show in Ready, and Later ones go to Unsorted. The app says how many went there

### AC-005.11 Midnight, clock changes and travel

- **Given** times just before and after midnight, the days the clocks change, and a device set to another time zone
- **When** lists load
- **Then** every task is on the right day for the account's time zone, whatever the device or the computer says
- **And** a list left open over midnight moves to the new day within 60 seconds while it's visible

### AC-005.12 Two devices, trouble and privacy

- **Given** another device, a lost connection or another account
- **When** I change a date
- **Then** a failed save keeps what I chose, says it wasn't saved and offers "Try again". Pressing twice saves once
- **And** a due date changed on one device and words on another both survive. If the two dates end up clashing, AC-005.7 decides by the last save to arrive
- **And** if the task became a loose end while I had it open, saving says so and changes nothing
- **And** another account's dated tasks are "not found", and loading my lists never changes theirs

## Non-functional requirements

- On a desktop, dates can be typed as well as picked. A phone opens its own date picker.
- "Remove" beside each date is a real button, because not every browser's date field has one.
- Ready with 2,000 dated tasks is no slower than the same list before this feature.
- The database change only adds. Every existing task stays as it is, with no dates.
- Logs hold no dates alongside a task, and no words or notes.
- Touch targets, contrast, keyboard order and screen-reader wording are as in 001 to 004.

## Out of scope

- Repeating tasks, times of day, reminders and notifications.
- Shortcuts such as "Tomorrow" or "Next week", a calendar view, and dates typed into the catch box.
- Dates on projects, and setting one in "Add a step" or "What's next?". Open the task to add it.
- Changing the time zone (009), and the weekly reset's look at coming dates (006).

## Open questions

None.
