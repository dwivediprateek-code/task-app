# 006 Weekly reset

Status: Implementing
Implements: R-010 (except changing reset day), R-003 and R-005 (inside a reset), R-006 (the reminder line), R-011 (W), the success measure, R-002, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone whose lists go stale, I want to be led through a short weekly reset, so that I can trust them again.

## Screens in this feature

| Screen | Change |
|---|---|
| Weekly reset | New, in More between Trash and Settings. Not started, part way, each step, finished |
| Ready | One line above the places when a reset is due, with a way to dismiss it |
| Settings | "Resets finished" |

| Step | Shows | Answers | Clear when |
|---|---|---|---|
| 1. Sort every loose end | The sort card, one at a time | As in sorting | Unsorted is empty |
| 2. Look at last week and next week | Overdue, then the week ahead by day, then Done with a count, closed until pressed | Looks right | I press it |
| 3. Give every project a next step | Stuck projects, one at a time | Add a step, Hand it to someone, Move to Later, Finish it | None are stuck |
| 4. Chase what's with others | Handed over 7 or more days ago, longest first, one at a time | Still waiting, Done, Take it back | Each has an answer |
| 5. Look through Later | Up to 10 tasks and projects, one at a time | Keep, Make ready, Delete | Each has an answer |

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-006.1 Start, stop and carry on

- **Given** the Weekly reset screen
- **When** I press "Start", stop part way and open it on another device within 7 days
- **Then** it offers "Carry on", at the same step with my answers kept. Opening the screen starts nothing
- **And** 7 days after it started, an unfinished one can't be carried on, and "Start" begins at step 1
- **And** pressing "Start" twice, or on two devices, starts one reset

### AC-006.2 Moving through the steps

- **Given** a reset under way
- **When** a step is cleared or skipped
- **Then** the next shows by itself, and focus and the screen reader move with it. A step with nothing to show clears itself, and the list of steps says "Nothing to do"
- **And** a cleared step stays cleared, even if something new is added
- **And** "Skip this step" is on every step, and says the reset won't count while a step is skipped
- **And** each step is marked done, skipped, current or to come in words or shape as well as colour

### AC-006.3 Step 1, loose ends

- **Given** loose ends
- **When** I sort them here
- **Then** the card works as it does in sorting, with its dates, projects, Undo and keys, and the step clears when Unsorted is empty
- **And** if some were skipped it offers "Sort the rest" or "Skip this step", with no link out to Ready
- **And** stopping, skipping the step or leaving with a changed card asks first, as in sorting
- **And** it doesn't clear while a thought on this device is still unsaved, and says so

### AC-006.4 Step 2, last and next week

- **Given** tasks done, overdue, due and coming back
- **When** I reach the step
- **Then** I see those done from this day last week up to today, everything overdue, and those due or coming back from today to this day next week. With others and Later tasks are included, and each says which it is
- **And** a task that is due and also coming back shows once, under the earlier day, with both dates
- **And** I can open any task, change it, and close it to return here. "Looks right" clears the step

### AC-006.5 Step 3, stuck projects

- **Given** stuck projects
- **When** I add a step with a place, hand it over by saying what I'm waiting for and from whom, move it to Later or finish it
- **Then** it stops being stuck and the next shows. The step clears when none are
- **And** something missing or too long is said beside its field. Finishing one with Later tasks asks what to do with them, as in Projects
- **And** "Skip this project" leaves it for the end. When only those are left, it offers "Go back to them" or "Skip this step"

### AC-006.6 Step 4, with others

- **Given** tasks handed over at least 7 days ago
- **When** I answer still waiting, done or take it back
- **Then** done and take it back change the task straight away, and taking it back asks for a place. Still waiting changes nothing, so it's asked again in the next reset
- **And** the step shows how many are left, and clears when each has an answer

### AC-006.7 Step 5, Later

- **Given** more than 10 tasks and projects in Later
- **When** I answer keep, make ready or delete
- **Then** I was shown 10, those looked at longest ago first, with never looked at before all others, oldest first. The 10 stay the same if I stop and carry on
- **And** keeping one, or putting something in Later, counts as looking at it today. Something put in Later during this reset isn't asked about again in it
- **And** making a task ready asks for a place if it has none, and a project becomes active. Deleting a project asks about its tasks, as in Later
- **And** a Later project is one item. Its tasks are never asked about on their own

### AC-006.8 Finishing, and what counts

- **Given** a reset at its last step
- **When** all five steps are clear
- **Then** it ends and counts for the reset week it ended in, in my time zone. The screen names that week and the next reset day, and leads to Ready
- **And** a week counts once. Finishing again in the same week says it was already counted
- **And** if any step was skipped, it first names them and offers "Do them now" or "End without counting". Doing them all makes it count
- **And** the finish screen claims only what is true now. If there are new loose ends or a stuck project, it says how many and links to them

### AC-006.9 The reminder line

- **Given** reset day has come
- **When** I open Ready
- **Then** one line says "Time for your weekly reset", or "Carry on with your weekly reset" if one is unfinished, and opens it
- **And** it goes once a reset counts for that week, or when I dismiss it. Dismissing hides it on all my devices until the next reset day
- **And** it first shows on the first reset day after the day I signed up

### AC-006.10 The success measure

- **Given** I've sorted at least one loose end
- **When** I open Settings
- **Then** it shows "Resets finished: 4 of the last 6 weeks", this week included. Before there are 6, it counts from the week I first sorted in, such as "2 of 3 weeks". Before I've sorted anything, it isn't shown
- **And** deleting that first task for good, or undoing the sort, doesn't move the first week

### AC-006.11 An answer that stops a project

- **Given** step 4 or 5
- **When** my answer leaves an active project stuck
- **Then** the app asks "What's next for (project)?" before the next item, as Ready does, with "Project finished" and "Not now"
- **And** "Not now" doesn't stop the reset from counting

### AC-006.12 A wrong answer

- **Given** an answer in steps 3 to 5, or the last card of step 1
- **When** the next item or step shows
- **Then** a line says what happened to which task or project, with "Open", where I can change it and come back

### AC-006.13 Two devices and trouble

- **Given** a lost connection, or another device
- **When** I answer
- **Then** a failed save stays on the same item with what I typed, says it wasn't saved and offers "Try again". Pressing twice answers once
- **And** if another device answered it, changed it or moved to another step, this one says so and shows the current step. Something no longer in the list it came from counts as answered
- **And** if the 7 days run out while it's open, the next answer still does what it says to the task, and the screen says the reset has run out and offers "Start"

### AC-006.14 Days, weeks and midnight

- **Given** times just before and after midnight, days the clocks change, and a device in another time zone
- **When** I finish a reset or open Ready
- **Then** the week is right for the account's time zone, whatever the device says
- **And** one started on Saturday and finished on Sunday counts for the new week, and the finish screen says so by naming it

### AC-006.15 Nobody reaches anyone else's reset

- **Given** two accounts
- **When** one reads or answers the other's reset
- **Then** it gets the same "not found" as for something that doesn't exist, and nothing changes. The same attempt made directly with the product database role fails too

## Non-functional requirements

- Every answer is saved on the server before the next one shows, and the answer and its change to the task are saved together or not at all.
- Phone: the list of steps, then one step filling the screen, with no catch box and the main button in reach. Stop and Back return to the list. Desktop: the steps beside the current one, with the catch box.
- W opens it, follows the existing switch, and is in the shortcut list.
- Tasks inside a Later project appear nowhere in a reset.
- The database change only adds. Existing tasks stay as they are, never looked at, and an account from before this feature starts its first week at its next sort.
- What is kept about a reset holds no words, names or notes, and neither do logs.
- Ready is no slower with the reminder line. Every step opens within 1 second with 2,000 tasks.
- Touch targets, contrast, keyboard order and screen-reader wording are as in 001 to 005.

## Out of scope

- Changing reset day from Sunday (009).
- Notifications outside the app.
- Starting over while one is unfinished. Carry on, or skip what's left.
- Undo in steps 3 to 5, a history of past resets, streaks, and finished projects in step 2.
- Asking about more than 10 Later things in one reset.

## Open questions

None.
