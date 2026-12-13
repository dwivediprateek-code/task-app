# 002 Sort into Ready

Status: Draft
Implements: R-005 (first step, place, skip, undo), R-006 (without projects and dates), R-011 (shortcuts), N-001, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with a pile of thoughts, I want to turn each into a first step at a place, so that I can open the app and see what I can do where I am.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-002.1 The quickest path

- **Given** loose ends in Unsorted
- **When** I open sorting, choose a place and press "File it"
- **Then** the oldest came first, its words were filled in and selected, no place was chosen for me, the task is now in Ready under that place, and the next card shows

### AC-002.2 Something is missing

- **Given** a card with an empty first step or no place
- **When** I press "File it"
- **Then** nothing is saved, the card says what is missing beside the field, and focus moves there

### AC-002.3 Skip, leave and finish

- **Given** several loose ends
- **When** I skip some and sort the rest
- **Then** it ends with the number skipped, and they return, oldest first, next time. Sorting everything ends with "All sorted" and a link to Ready. Leaving or skipping a changed card asks whether to keep editing or discard

### AC-002.4 Undo

- **Given** a card I just filed
- **When** I press "Undo" before finishing the next one or closing sorting
- **Then** the loose end is back exactly as it was. If it has since changed on another device, undo says so and does nothing. If I changed the words, the filed task's note had kept the original

### AC-002.5 Trouble while sorting

- **Given** a lost connection, or a loose end already sorted elsewhere
- **When** I press "File it"
- **Then** a failed save keeps the card filled in and offers "Try again". An already sorted one says so and moves on

### AC-002.6 Ready on a desktop

- **Given** ready tasks in several places
- **When** I open Ready, which is now the first screen after sign-in
- **Then** each place with tasks is a column in my order, scrolling sideways past five, and empty places are hidden

### AC-002.7 Ready on a phone

- **Given** ready tasks in several places
- **When** I open Ready
- **Then** places are stacked bands with counts, one open at a time, starting with the last one I opened on this phone, or the first if that isn't possible

### AC-002.8 Tick and undo

- **Given** a ready task
- **When** I tick it
- **Then** it stays struck through for 5 seconds with "Undo", then goes. Undo puts it back where it was

### AC-002.9 Nothing ready, and a lot ready

- **Given** no ready tasks, or 2,000 tasks in total
- **When** I open Ready
- **Then** with none, it suggests sorting if there are loose ends, otherwise adding a thought. With 2,000, it shows within 1 second on the owner's phone

## Non-functional requirements

- On a desktop, Tab moves through the card, 1 to 8 chooses a place when not typing, Ctrl or Cmd with Enter files it, and S and G then R work.
- On a phone, "File it" stays in reach and above the keyboard.
- Place colours always come with the place's name.

## Out of scope

- Someone else, Keep for later, Already done and Delete, and the Done list (003).
- Projects (004) and dates (005).

## Open questions

1. Until 003 there is no Done list, so a ticked task can't be brought back after 5 seconds. **My pick:** accept it, because only pretend tasks exist until 008.
