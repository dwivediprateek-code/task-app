# 009 Places and settings

Status: Implementing
Implements: R-004 (changing places), R-009 (changing the time zone), R-010 (changing reset day), R-002, R-011, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works. The choices made here are D-097 to D-101 in the [decision log](../../interview/decision-log.md).

## Story

As someone with my own routines, I want to shape my places, time zone and reset day, so that the app fits my life and not the other way round.

## Screens in this feature

| Screen | Change |
|---|---|
| Settings | New "Places" section first. "Weekly reset" gains the reset day. New "Time zone" section. The rest stays as it is |
| Ready, Sort, Task, Projects, reset steps | Follow the places' names, colours and order. Nothing new on them |

Settings order: Places, Weekly reset (reset day, then resets finished), Time zone, Account, Keyboard shortcuts, Sign out.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-009.1 See and add places

- **Given** Settings
- **When** I look at Places
- **Then** I see my places in my order, each with its colour and the colour's name
- **When** I press "Add a place", type a name and save
- **Then** it's added at the end, with the first colour no other place has, which I can change before saving
- **And** with 8 places, "Add a place" is replaced by "8 places is the most"

### AC-009.2 Rename a place

- **Given** a place other than Anywhere
- **When** I change its name and save, by the button or Enter
- **Then** Ready, the sort card and the task page show the new name, and its tasks stay with it
- **And** spaces at either end are dropped. An empty name, more than 20 characters, or a name another place has, ignoring case, is refused and said beside the box, which keeps what I typed
- **And** Escape, or "Cancel", leaves the name as it was

### AC-009.3 Recolour a place

- **Given** the eight colours, each a button with its name
- **When** I choose a colour no other place has
- **Then** the place takes it straight away
- **When** I choose a colour another place has
- **Then** the two swap, and the app says so, for example "Calls is now blue"

### AC-009.4 Reorder places

- **Given** two or more places
- **When** I press "Move up" or "Move down" on one
- **Then** it moves one step, and the keyboard focus stays on the button I pressed. The first place has no "Move up" and the last no "Move down"
- **When** I drag a place by its handle, with a mouse or a finger, and let go
- **Then** it lands where I dropped it. Letting go outside the list, or pressing Escape while dragging, leaves the order as it was. Dragging on a phone doesn't scroll the page by mistake, and scrolling doesn't start a drag
- **And** Ready, the place buttons on every card and the number keys 1 to 8 when sorting follow the new order

### AC-009.5 Delete a place

- **Given** a place with tasks, including ones in Done, Later and Trash
- **When** I press "Delete"
- **Then** it asks first, saying how many tasks will move to Anywhere, or that it has none
- **When** I confirm
- **Then** the place is gone, every task that was at it is at Anywhere, and the app says how many moved
- **And** "Keep it" or Escape changes nothing, and focus returns to "Delete"

### AC-009.6 Anywhere stays

- **Given** the place called Anywhere
- **When** I look at it in Settings
- **Then** it has no way to rename or delete it, and says "Anywhere can't be renamed or deleted". I can still recolour and move it
- **And** no other place can be called Anywhere, in any case

### AC-009.7 Eight long names fit

- **Given** 8 places, each with a 20-character name
- **When** I open Ready, sort a loose end, open a task, add a step to a project and answer "What's next?"
- **Then** every place button is visible, at least 44 by 44 pixels, and the page doesn't scroll sideways, on the phone and desktop test sizes. Ready's desktop columns still scroll sideways past five, as before

### AC-009.8 Another device changed them

- **Given** places changed on one device
- **When** I return to, or keep open, another device
- **Then** it shows the change within 60 seconds
- **And** a sort card or task page that had the deleted place chosen says "That place is no longer there. Choose another", keeping everything else
- **And** a rename to a name taken in the meantime is refused and said beside the box. A change to a place deleted in the meantime says it's gone
- **And** Ready opens its first place when the one it last had open is gone

### AC-009.9 Change the time zone

- **Given** dated tasks, and Settings showing my time zone and today's date in it
- **When** I choose another zone from the list
- **Then** due, bring back and handed over dates stay the same dates, and "today", "overdue", "due today", what comes back and the reset week follow the new zone
- **And** if this device is in a different zone from the account, Settings offers "Use this device's zone (Asia/Kolkata)"
- **And** a Later task that already came back to Unsorted stays there, even if the new zone makes it yesterday again

### AC-009.10 Change reset day

- **Given** Sunday as reset day, on Tuesday 15 December
- **When** I choose Monday
- **Then** Settings says "This week runs until Sunday 20 December. Weeks start on Mondays from 21 December"
- **And** choosing the weekday it is today means the same day next week, never today
- **And** choosing again before the change starts replaces it, and choosing the old day cancels it

### AC-009.11 Weeks after a change

- **Given** a reset day change
- **When** I finish resets before and after it
- **Then** past weeks keep their dates, the stretched or shortened week counts once however many resets I finish in it, and the finish screen names the week with its real first day
- **And** "Resets finished" counts reset weeks, whatever their length
- **And** a dismissed reminder on Ready stays hidden until the stretched week ends. For an account with no reminder yet, it first shows on the first reset day after sign-up, by the new day

### AC-009.12 Saves that fail

- **Given** any change in this feature
- **When** it can't be saved
- **Then** what I typed or chose stays, the app says it wasn't saved, and offers "Try again". Pressing it twice, or a repeat after a lost answer, makes one change

### AC-009.13 Only my own

- **Given** another account's place
- **When** I try to change or delete it by its ID
- **Then** it's "not found", and nothing changes

## Non-functional requirements

- N-002: every control is reachable by Tab, has a visible focus, and is at least 44 by 44 pixels. Colours are always named in words.
- Deleting a place, moving its tasks and swapping colours each happen all at once or not at all.

## Out of scope

- More than 8 places, custom colours, and an icon for each place.
- Undo for deleting a place. It asks first instead.
- Telling a person who travels that their zone differs anywhere but Settings.
- Offline changes to settings (010 covers offline reading).

## Open questions

None.
