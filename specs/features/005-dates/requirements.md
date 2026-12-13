# 005 Dates

Status: Draft
Implements: R-005 (dates), R-006 (due order), R-009, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with things that matter on a day, I want due dates and a way to put tasks away until later, so that I see them when they count and not before.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-005.1 Due

- **Given** ready tasks with and without due dates
- **When** I open Ready
- **Then** each place shows overdue, due today, later by date, then none, with words such as "due Friday" or "overdue since 4 Dec". A due date never hides a task

### AC-005.2 Dates while sorting

- **Given** a card
- **When** I open "Add a date"
- **Then** I can set due and, only for Me, "bring back on". If switching to Someone else would drop a bring-back date, the card says so before filing

### AC-005.3 Bring back on

- **Given** a Ready task with a "bring back on" date
- **When** that day starts in my time zone
- **Then** it appears in Ready. Until then it's only under "Coming back", by date, where I can open and edit it

### AC-005.4 Later things return

- **Given** a Later task with a "bring back on" date
- **When** that day starts
- **Then** it's a loose end again, without its place, project or dates, and its note names the project it had. This happens once, even if the computer was off or two devices open together

### AC-005.5 Dates that clash

- **Given** a bring-back date in the past or after a due date that is still ahead
- **When** I save it
- **Then** it's refused with the reason. Moving a due date to before the bring-back date removes the bring-back date and says so

### AC-005.6 Midnight and clock changes

- **Given** times just before and after midnight, and the days the clocks change
- **When** lists load
- **Then** every task is on the right day for the account's time zone, whatever the computer's own zone is

## Non-functional requirements

- Dates can be typed as well as picked.

## Out of scope

- Repeating tasks, times of day and reminders.
- Changing the time zone (009).

## Open questions

1. If a Later task sits inside a project that is itself in Later, does its date still bring it back? **My pick:** no. It waits until the project is active, because R-007 hides everything in that project from coming dates.
