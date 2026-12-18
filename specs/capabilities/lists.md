# Ready and the other lists

Covers: Ready, With others, Later, Done, Trash, the task page, and moving between lists
Last changed by: 011-new-look

How this part of the product behaves today. Read this, not old feature folders, to learn current behaviour. Feature folders keep the history; this file keeps the present.

## Rules

### Ready on a desktop

Each place with tasks is a full-colour card column in my place order; empty places are hidden. Five fit side by side at 1280 pixels beside the menu and more scroll sideways, by keyboard too. Within a place, order follows due dates (see dates.md), then whichever became Ready first.

From: AC-002.7, AC-011.4

### Ready on a phone

Places are stacked colour bands with counts, exactly one open: the last one opened on this phone, or the first if that's gone or empty. Cards keep a 16 pixel margin from the screen edges.

From: AC-002.8, AC-009.8, AC-011.4

### Tick and undo

A tick saves at once, shows a filled ink circle and struck-through words within 150 ms, and the task leaves after 5 seconds with "Undo". The 5 seconds pause while focus or the pointer is on "Undo"; focus then moves to the next task. A failed tick or undo returns to how it was and offers "Try again". Leaving Ready ends the chance to undo.

From: AC-002.9, AC-011.4

### Empty, large or failing

With nothing Ready it says "Nothing is ready", naming a stuck project first and offering sorting first if there are loose ends; with nothing at all it leads to the catch box. 2,000 Ready tasks show within 1 second on the owner's phone. A failed load keeps what was shown; with nothing loaded it says so and offers "Try again".

From: AC-002.10, AC-004.7

### Changes from other devices

Tasks filed or ticked on one device show on the other when it's returned to, or within 60 seconds while visible, without moving focus.

From: AC-002.11

### With others

Longest wait first, each row with its words, who has it and the day handed over. "Done" finishes it, "Take it back" asks for a place and makes it Ready, "Edit" opens it. Empty and failed-load states read the same way on every list.

From: AC-003.4

### Later

Newest caught first, each with its place if any. "Make ready" asks for a place if needed, "Edit" opens it, "Delete" moves it to Trash.

From: AC-003.5

### Done and reopening

Shows the last 90 days by day done, newest first; older ones are kept but hidden. "Reopen" makes it Ready, asks for a place if it has none, and drops any name.

From: AC-003.6

### Trash

Shows the last 30 days, newest first, with days left. "Restore" returns it to its earlier state, at Anywhere if its place is gone; if it changed elsewhere, restore says so and does nothing. After 30 days it's deleted for good while the app runs, even if nobody opens Trash.

From: AC-003.7

### Open any task

Words, note, place, project and state can be changed: a full page on a phone, a panel right of the list on a desktop. Each state asks for what it needs (Ready a place, With others a name, Done records the moment, Trash remembers the earlier state); nothing returns to Unsorted except through a bring-back date. Only changed fields save, so different fields changed on two devices both survive. Notes are plain text; only http and https links open, in a new tab. Closing returns to the same place in the list with focus on the task.

From: AC-003.8, AC-004.11

### Finding the lists

More lists each list with its count, marks the current one, and Back returns where I came from. Counts leave out tasks still loading or not saved and update without a reload.

From: AC-003.9
