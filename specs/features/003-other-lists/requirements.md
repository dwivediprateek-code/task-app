# 003 Other lists

Status: Draft
Implements: R-005 (someone else and the three quick buttons), R-006 (reopen), R-008, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone whose tasks aren't all mine or all for now, I want to hand over, postpone, finish or delete them and find them again, so that Ready holds only what I can do.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-003.1 Someone else has it

- **Given** a loose end
- **When** I choose "Someone else", type who and what I'm waiting for, and file it
- **Then** it's in With others with the name and today's date. Switching between Me and Someone else before filing loses nothing, and only the chosen side is saved

### AC-003.2 Three quick buttons

- **Given** any card, filled in or not
- **When** I press "Keep for later", "Already done" or "Delete"
- **Then** it goes to Later, Done or Trash, keeping what R-005 says each keeps. An emptied first step uses the original words for the first two

### AC-003.3 Undo covers all four

- **Given** a card I just finished with any button
- **When** I press "Undo"
- **Then** the loose end is back exactly as it was, and out of Trash if it was deleted

### AC-003.4 With others

- **Given** tasks handed over on different days
- **When** I open With others
- **Then** the longest wait is first, and I can mark one done, take it back by choosing a place, or edit it

### AC-003.5 Later

- **Given** things kept for later
- **When** I open Later
- **Then** the newest is first, and I can make one ready, choosing a place if it has none, edit it or delete it

### AC-003.6 Done and reopening

- **Given** tasks finished over several months
- **When** I open Done
- **Then** I see the last 90 days, newest first, and can reopen one as Ready. It asks for a place if it has none and drops any name

### AC-003.7 Trash

- **Given** deleted tasks
- **When** I restore one within 30 days
- **Then** it returns to the state it had, or to Anywhere if its place is gone, and says so. After 30 days it's deleted for good, even if nobody opens the app

### AC-003.8 Open any task

- **Given** a task in any list
- **When** I open it
- **Then** I can read and edit its words, note, place and state, on a full page on a phone and in a panel on a desktop. Web addresses in the note can be opened. If two devices edit different fields, both changes stay

## Non-functional requirements

- The note is shown as plain text only, so pasted code can't run.
- Every list has empty, loading and failed states that don't make the page jump.

## Out of scope

- Projects inside Later and Trash (004).
- Dates (005).

## Open questions

None.
