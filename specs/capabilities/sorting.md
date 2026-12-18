# Sorting loose ends

Covers: the sort card that turns a thought into a filed task, and its quick actions
Last changed by: 011-new-look

How this part of the product behaves today. Read this, not old feature folders, to learn current behaviour. Feature folders keep the history; this file keeps the present.

## Rules

### The quickest path

Sorting shows the oldest loose end first, with its words filled in and no place chosen. Choosing a place and pressing "File it" makes it Ready under that place and shows the next card; pressing twice files once. On a desktop the words are pre-selected; on a phone they're selected on tap so the keyboard doesn't cover the places. Sorting fills the screen with no menu or catch box, and the card shows a progress bar, the thought, First step, a Me / Someone else switch and the places as colour tiles, the chosen one ringed and ticked.

From: AC-002.1, AC-011.3, AC-011.5

### Fields that are missing or too long

Nothing is saved; each problem is said beside its field and focus moves to the first. Spaces alone count as empty, and text over a limit is never cut.

From: AC-002.2

### The original words are kept

Filing puts the original words at the start of the task's note. If that would pass 10,000 characters, nothing is saved and the card offers "Use the original words".

From: AC-002.3

### Someone else has it

Choosing "Someone else" with what I'm waiting for and a name of 1 to 60 characters files it to With others, dated today in the account's time zone, with no place. Switching between Me and Someone else keeps both sides' typing; only the chosen side is saved.

From: AC-003.1

### More actions

"Keep for later", "Already done" and "Delete" sit behind one "More actions" control and save in one step, even on an untouched card. Later keeps first step, note, place, project and dates but drops a name; Already done keeps everything; Delete ignores the card and moves the original to Trash.

From: AC-003.2, AC-004.4, AC-005.2

### Projects and dates on the card

The card can join a task to no project, an active project, or a new one named from the first 120 characters of the words, created only when the card saves. It can set a due date and, for Me, a "bring back on" date. A project that's no longer active is refused and the card asks again. The next card starts with no project and no dates.

From: AC-004.4, AC-005.2

### Skip, stop and finish

Skipped cards return, oldest first, next time; the ending gives the number skipped, or "All sorted" with a link to Ready. Leaving a changed card by any route asks "Keep editing" or "Discard". New thoughts join the end, and ones not yet on the server are counted as waiting rather than sortable.

From: AC-002.4

### Undo

"Undo", available until the next card is finished or sorting closes, puts the loose end back in Unsorted exactly as it was, whichever of the four actions was used, and reopens its card with the place, project and dates I had set. It removes a project that card created if nothing else uses it. If the task changed on another device, undo says so and does nothing.

From: AC-002.5, AC-003.3, AC-004.4, AC-005.2

### Trouble while sorting

A failed save keeps the card filled in and offers "Try again", filing once even if the first try landed. A loose end sorted elsewhere is left alone and skipped. Another device never changes the card in use or moves its focus. An ended session opens sign-in in place and keeps the card for the same account.

From: AC-002.6

### Keyboard shortcuts

S opens sorting and G then R opens Ready. On a card Tab moves through fields, 1 to 8 choose a place in the current place order, and Ctrl or Cmd with Enter files it. Shortcuts do nothing while typing or while a card has changes, and follow the on/off switch.

From: AC-002.13, AC-009.4
