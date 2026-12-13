# 002 Sort into Ready

Status: Implementing
Implements: R-005 (first step, place, skip, undo), R-006 (without projects and dates), R-011 (shortcuts), R-002, N-001, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with a pile of thoughts, I want to turn each into a first step at a place, so that I can open the app and see what I can do where I am.

## Screens in this feature

| Screen | Holds |
|---|---|
| Ready | The first screen after sign-in. Tasks by place, each with a box to tick |
| Unsorted | As before, plus "Start sorting" when there is something to sort |
| Sort | One card: the original words, how many come after it, its note behind "Note" if it has one, First step, Place, "File it", "Skip" and "Stop" |

The menu holds Ready, Unsorted with its count, and Settings. On a phone, Sort fills the screen without the menu or the catching box. Nothing from a later feature shows as a dead button, so the card has no Who, Project, dates or quick buttons yet.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-002.1 The quickest path

- **Given** loose ends in Unsorted
- **When** I open sorting, choose a place and press "File it"
- **Then** the oldest came first, its words were filled in, no place was chosen for me, the task is now in Ready under that place, and the next card shows
- **And** on a desktop the words are selected when the card opens, so typing replaces them. On a phone they're selected when I tap them, and the keyboard stays closed until then, so the places aren't covered
- **And** pressing "File it" twice files one task and leaves the next card alone

### AC-002.2 Something is missing or too long

- **Given** a card with an empty first step, one over 500 characters, or no place
- **When** I press "File it"
- **Then** nothing is saved, the card says what is wrong beside each field, and focus moves to the first of them. Spaces alone count as empty. Text over the limit is never cut, and the card says how much to remove

### AC-002.3 The original words are kept

- **Given** a card whose first step I changed
- **When** I file it
- **Then** the task's note starts with the original words, followed by the note it already had. Spaces around the words don't count as a change
- **And** if that would take the note past 10,000 characters, nothing is saved, and the card says the note is too long to keep the original words and offers "Use the original words"

### AC-002.4 Skip, stop and finish

- **Given** several loose ends
- **When** I skip some and sort the rest
- **Then** it ends with the number skipped, and they return, oldest first, next time. Sorting everything ends with "All sorted" and a link to Ready. Opening sorting with nothing to sort shows "All sorted" too
- **And** skipping, "Stop", the Back button or a menu link on a changed card asks first: "Keep editing" or "Discard". Closing or reloading the page asks where the browser allows it. iPhones don't
- **And** thoughts added meanwhile, here or on another device, join the end. One still "Saving" or "Not saved" can't be sorted yet, and the ending says how many are waiting instead of "All sorted"

### AC-002.5 Undo a filed card

- **Given** a card I just filed
- **When** I press "Undo" before filing the next one or closing sorting, including on the ending after the last card
- **Then** the loose end is back in Unsorted exactly as it was, with its original words, note and position in the list, and gone from Ready
- **And** its card opens again with the first step and place I had filled in, so a wrong place is one tap to fix. If the card I was on has changes, it asks "Keep editing" or "Discard" first
- **And** if the task has changed on another device, including being ticked, undo says so and does nothing. Skipping doesn't use up the undo

### AC-002.6 Trouble while sorting

- **Given** a lost connection, no answer in 10 seconds, or a loose end already sorted elsewhere
- **When** I press "File it" or "Undo"
- **Then** a failed save keeps the card filled in, says it wasn't saved and offers "Try again". If the first try had in fact been saved, trying again files it once and moves on as normal
- **And** a loose end sorted on another device says so, leaves that version alone, and moves on
- **And** the card I'm on never changes or loses focus because another device did something
- **And** if my session has ended, sign-in opens without reloading, and the card is still filled in after signing in to the same account. Signing in to another account discards it

### AC-002.7 Ready on a desktop

- **Given** ready tasks in several places
- **When** I open Ready
- **Then** each place with tasks is a column in my order, and places with none are hidden. Five fit side by side at 1280 pixels, and more scroll sideways, by keyboard too
- **And** within a place, whichever became Ready first is at the top

### AC-002.8 Ready on a phone

- **Given** ready tasks in several places
- **When** I open Ready
- **Then** places are stacked bands with counts and exactly one open, starting with the last one I opened on this phone, or the first if it's forgotten or has no tasks. Opening another closes the first

### AC-002.9 Tick and undo

- **Given** a ready task
- **When** I tick it
- **Then** it's saved as done at once, leaves the count, and stays struck through for 5 seconds with "Undo", then goes. Undo puts it back where it was. Several can be ticked in a row, each with its own 5 seconds
- **And** the 5 seconds wait while the keyboard focus or the mouse pointer is on "Undo". When a task goes, focus moves to the next one, never to the top of the page
- **And** the last task in a place keeps that place on screen until it goes. Leaving Ready ends the chance to undo
- **And** a tick or undo that can't be saved returns to how it was, says so and offers "Try again". If the task has changed on another device, undo says so and does nothing

### AC-002.10 Nothing ready, a lot ready, or no connection

- **Given** no ready tasks, or 2,000 tasks in total
- **When** I open Ready
- **Then** with none, it says "Nothing is ready" and offers to sort if there are loose ends. Otherwise it says "Add whatever is on your mind" and leads to the box
- **And** with 2,000, even if all are Ready, it shows within 1 second on the owner's phone
- **And** if loading fails, a list already shown stays and says it may be out of date. If nothing has loaded, it says so and offers "Try again"

### AC-002.11 Ready comes first

- **Given** someone signing up or signing in
- **When** they're let in
- **Then** they're on Ready, or the screen whose link they opened. This replaces Unsorted in AC-001.1 and AC-001.2
- **And** tasks filed or ticked on one device show on the other when it's returned to, or within 60 seconds while visible, without moving focus

### AC-002.12 Nobody reaches anyone else's tasks or places

- **Given** two accounts
- **When** one reads, files, ticks or undoes a task with the other's ID, or files its own task at the other's place
- **Then** it gets the same "not found" as for something that doesn't exist, and nothing changes. The same attempt made directly with the product database role fails too

### AC-002.13 Keyboard shortcuts

- **Given** a desktop
- **When** I press S, or G then R
- **Then** sorting or Ready opens. On a card, Tab moves through the fields, 1 to 8 chooses a place when not typing, and Ctrl or Cmd with Enter files it. So the quickest path is Tab, a number, then Ctrl or Cmd with Enter
- **And** S, G, N and the numbers follow the existing switch and do nothing while typing. S, G and N also do nothing while a card has changes. The shortcut list shows the new ones

## Non-functional requirements

- On a phone, "File it" stays in reach and above the keyboard.
- Place colours always come with the place's name. The chosen place is marked by more than colour.
- Errors, ticks, undo and each new card are announced to screen readers. Touch targets and accessibility checks are as in 001.
- The first step wraps, but is one line of text: Enter moves to the places, and pasted line breaks become spaces.
- The database change only adds. No existing thought is altered or removed.
- Logs hold no words, notes or place names.

## Out of scope

- Someone else, Keep for later, Already done, Delete, the Done list, and opening or editing a task (003). Until then a ticked task can't be brought back once its 5 seconds are over, a filed task's note can't be read, and a mistaken thought must be filed and ticked to clear it. Only pretend tasks exist until 008.
- Projects (004) and dates (005), including "What's next?" after a tick.
- Changing places (009). Everyone has the five defaults, so more than five columns is checked only by tests.
- Sorting or ticking offline. Reading Ready offline comes in 010.

## Open questions

None.
