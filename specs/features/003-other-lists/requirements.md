# 003 Other lists

Status: Implementing
Implements: R-005 (someone else and the three quick buttons), R-006 (reopen), R-008, R-011 (task editing), N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone whose tasks aren't all mine or all for now, I want to hand over, postpone, finish or delete them and find them again, so that Ready holds only what I can do.

## Screens in this feature

| Screen | Holds |
|---|---|
| Sort | As before, plus "Me" and "Someone else", "What you're waiting for", a name, the three quick actions and Undo |
| More | Links to With others, Later, Done and Trash, each with its count |
| With others | Tasks longest waiting first, with the name and the day it was handed over. "Done", "Take it back", "Edit" |
| Later | Tasks newest caught first. "Make ready", "Edit", "Delete" |
| Done | The last 90 days, newest done first. "Reopen", "Edit" |
| Trash | Tasks deleted in the last 30 days, newest deleted first, with days left. "Restore", "Edit" |
| Task | Words, note, place, state and who has it. A full page on a phone; a panel on the right of the list on a desktop. "Close" |

The menu holds Ready, Unsorted with its count, More, and Settings. More is a page, so the phone and desktop use the same links. Nothing from a later feature shows as a dead button: no project, dates, search or bulk actions yet.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-003.1 Someone else has it

- **Given** a loose end
- **When** I choose "Someone else", type what I'm waiting for and a name of 1 to 60 characters, and press "File it"
- **Then** it's in With others with that name and today's date in my time zone, with no place
- **And** switching between Me and Someone else keeps what I typed on both sides until a button is pressed; only the chosen side is saved
- **And** an empty or too-long "What you're waiting for" or name is said beside its field, focus moves there, and nothing is saved. A failed save keeps the card and offers "Try again". Pressing "File it" twice files one task

### AC-003.2 Three quick buttons

- **Given** any card, filled in or not
- **When** I open "More actions" and press "Keep for later", "Already done" or "Delete"
- **Then** it goes to Later, Done or Trash in one save, keeping what R-005 says each keeps: Later keeps the first step, note and place but drops a name; Already done keeps everything; Delete ignores the card and takes the original loose end
- **And** if I emptied the first step, Later and Already done use the original words
- **And** the three work on an untouched card, without a place or name, and sit behind one "More actions" control so "File it" stays in reach
- **And** pressing one twice saves once. A failed save keeps the card, says it wasn't saved and offers "Try again"

### AC-003.3 Undo covers all four

- **Given** a card I just finished with File it, Keep for later, Already done or Delete
- **When** I press "Undo" before finishing the next card or closing sorting, including on the ending after the last card
- **Then** the loose end is back in Unsorted exactly as it was, with its original words, note and position, and out of Trash if it was deleted
- **And** its card opens again with the first step and place I had filled in, so a wrong place is one tap to fix
- **And** if the task has changed on another device, undo says so and does nothing. Skipping doesn't use up the undo
- **And** if the card I was on has changes, it asks "Keep editing" or "Discard" first

### AC-003.4 With others

- **Given** tasks handed over on different days
- **When** I open With others
- **Then** the longest wait is first, and each row shows its words, who has it and the day it was handed over
- **And** "Done" moves it to Done with today's moment. "Take it back" asks for a place and makes it Ready; cancelling leaves it alone. "Edit" opens the task
- **And** with none it says so and offers a way back to Unsorted. A failed load keeps what was shown and says it may be out of date; with nothing loaded it says so and offers "Try again"

### AC-003.5 Later

- **Given** things kept for later
- **When** I open Later
- **Then** the newest caught is first, and each row shows its words and its place if it has one
- **And** "Make ready" asks for a place when it has none and makes it Ready; "Edit" opens the task; "Delete" moves it to Trash
- **And** with none, a failed load and an empty list read as in AC-003.4

### AC-003.6 Done and reopening

- **Given** tasks finished over several months
- **When** I open Done
- **Then** I see the last 90 days by the day it was done, newest first, and older ones are kept but not shown
- **And** "Reopen" makes it Ready, asks for a place if it has none, and drops any name. Cancelling the place leaves it Done
- **And** with none, a failed load and an empty list read as in AC-003.4

### AC-003.7 Trash

- **Given** deleted tasks
- **When** I open Trash
- **Then** I see the last 30 days, newest deleted first, each with how many days are left
- **And** "Restore" puts it back in the state it had. If its place is gone it goes to Anywhere and says so. If the task changed on another device since, restore says so and does nothing
- **And** after 30 days it's deleted for good at the next moment the app is running, even if nobody opens Trash. Restoring after that says it's not found
- **And** with none, a failed load and an empty list read as in AC-003.4

### AC-003.8 Open any task

- **Given** a task in any list
- **When** I open it
- **Then** I can read and change its words, note, place and state, on a full page on a phone and in a panel on the right of the list on a desktop. A direct address opens the task as a page; another account's task is "not found"
- **And** choosing a state follows its needs: Ready asks for a place; With others asks for a name and hands it over today; Later drops the name; Done records the moment; Trash remembers the state it came from. Nothing returns to Unsorted by hand
- **And** only the fields I changed are saved. Two devices changing different fields keep both changes; the last save wins for the same field. A failed save keeps my edits and offers "Try again"
- **And** the note is plain text, and only web addresses starting with http or https open, in a new tab. Nothing else in the note runs
- **And** on a desktop, closing the panel returns to the list in the same place with focus back on the task. A phone's Back button returns to the list

### AC-003.9 Finding the lists

- **Given** any of the four lists
- **When** I open More
- **Then** each link shows its count, the current one is marked, and Back returns where I came from. Counts match the lists without opening them
- **And** counts leave out tasks loading or not saved, and update after a change without a reload

## Non-functional requirements

- Touch targets, contrast, keyboard order and screen-reader wording are as in 001 and 002. Each new screen state has the same accessibility check.
- Lists show their loading, empty and failed states without moving what is already on screen.
- Logs hold no words, notes, names or place names.
- The database change only adds or widens. Existing thoughts, Ready tasks and ticks stay as they are.
- The 30-day Trash clean-up runs at server start and once a day, in small batches.

## Out of scope

- Projects inside Later and Trash, and the project field in a task (004).
- Dates, bringing back and due order (005).
- Search in Done (later version).
- Deleting for good by hand, bulk actions, and reordering or filtering lists.
- Changing places (009), including the place-gone case beyond using Anywhere.

## Open questions

None.
