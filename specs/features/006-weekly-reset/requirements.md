# 006 Weekly reset

Status: Draft
Implements: R-010, the success measure, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone whose lists go stale, I want to be led through a short weekly reset, so that I can trust them again.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-006.1 Start, stop and carry on

- **Given** the Weekly reset screen
- **When** I press "Start", stop part way and open it on another device within 7 days
- **Then** I carry on at the same step with my answers kept. Opening the screen starts nothing. After 7 days the next one starts from step 1

### AC-006.2 Moving through the steps

- **Given** a reset under way
- **When** a step is cleared or skipped
- **Then** the next shows by itself. A step with nothing to show clears itself and says so. A cleared step stays cleared even if something new is added

### AC-006.3 Step 1, loose ends

- **Given** loose ends
- **When** I sort them here
- **Then** the step clears when Unsorted is empty. If some were skipped it offers "Sort the rest" or "Skip this step"

### AC-006.4 Step 2, last and next week

- **Given** tasks done, overdue, due and coming back
- **When** I reach the step
- **Then** I see the last 7 days and next 7, including Later ones, and "Looks right" clears it

### AC-006.5 Step 3, stuck projects

- **Given** stuck projects
- **When** I add a step, hand it over, move it to Later or finish it
- **Then** each stops being stuck, and the step clears when none are

### AC-006.6 Step 4, with others

- **Given** tasks handed over at least 7 days ago
- **When** I answer still waiting, done or take it back
- **Then** done and take it back change the task straight away, and the step clears when each has an answer

### AC-006.7 Step 5, Later

- **Given** more than 10 tasks and projects in Later
- **When** I answer keep, make ready or delete
- **Then** I was shown 10, those looked at longest ago first, and keeping one puts it to the back of the queue

### AC-006.8 What counts

- **Given** a finished reset
- **When** all five steps were clear
- **Then** it counts for the reset week it ended in, once. With any step skipped it ends but isn't counted

### AC-006.9 The reminder line

- **Given** reset day has come
- **When** I open Ready
- **Then** one line says "Time for your weekly reset", or "Carry on with your weekly reset", until one counts or I dismiss it for that week. It first shows on the first reset day after sign-up

### AC-006.10 The success measure

- **Given** I've sorted at least one loose end
- **When** I open Settings
- **Then** it shows "Resets finished: N of the last 6 weeks", counting only weeks since the one I first sorted in

## Non-functional requirements

- Every answer is saved on the server before the next one shows.
- Phone: the steps, then one at a time. Desktop: the steps beside the current one. W opens it.

## Out of scope

- Changing reset day from Sunday (009).
- Notifications outside the app.

## Open questions

1. If a reset starts on Saturday and ends on Sunday, it counts for the new week, by R-010. **My pick:** keep the rule, and have the finish screen name the week it counted for.
