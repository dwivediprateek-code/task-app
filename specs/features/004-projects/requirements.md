# 004 Projects

Status: Implementing
Implements: R-005 (project), R-006 (project on a task, what's next, stuck project when nothing is ready), R-007, R-008 (projects in Later, Done and Trash), R-011 (G then P), R-002, N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with bigger things to finish, I want to group tasks and see what has stopped moving, so that nothing stalls without my noticing.

## Screens in this feature

| Screen | Change |
|---|---|
| Menu | Ready, Unsorted with its count, Projects, More. Settings moves into More, as the [screens](../../product/screens.md) already say |
| Projects | Active projects, stuck ones first, then by name. Each shows its name and one line: "Stuck: no next step", or "2 ready", or "1 with others" if none are ready. "Add a project" |
| Project | Name, "Done when", its tasks, "Add a step", and what can be done with it. A page on a phone; beside the list on a desktop |
| Sort | A Project field, set to None |
| Ready | Each task's project under its words. "What's next?" after a tick |
| Task | A Project field |
| Later, Done, Trash | Projects listed among the tasks and marked "Project". The counts on More include them |

| Project is | Can be |
|---|---|
| Active | edited, given a step, finished, moved to Later, deleted |
| Later | edited, made active, deleted |
| Finished | edited, reopened (becomes active), deleted |
| In Trash | restored to the state it had, for 30 days |

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-004.1 Create and edit

- **Given** the Projects screen
- **When** I add a project with a name of 1 to 120 characters and perhaps "Done when" of up to 300
- **Then** it opens, marked stuck because it has no step yet, with "Add a step" ready to use. Two projects may share a name
- **And** I can edit both later. An empty or too-long field is said beside it, focus moves there, and nothing is saved
- **And** with no active projects the screen says so and offers "Add a project"

### AC-004.2 Add a step

- **Given** an active project
- **When** I type a step of 1 to 500 characters, choose a place and add it
- **Then** it's a Ready task in that project, and shows in Ready with the project's name. The box clears, so I can add another
- **And** a missing step or place is said beside its field. Steps have no enforced order

### AC-004.3 A project's own tasks

- **Given** a project with tasks
- **When** I open it
- **Then** I see those Ready, With others and Later, then "Done" with a count, closed until pressed. Tasks in Trash don't show
- **And** in an active project I can tick a Ready one, with the same 5 seconds and "Undo" as in Ready
- **And** opening a task and closing it returns me to the project, with focus back on that task

### AC-004.4 Choose a project while sorting

- **Given** a card, for Me or Someone else
- **When** I choose None, an active project or a new one, and file it
- **Then** the task joins it. A new one starts with the first 120 characters of the original words as its name, which I can change
- **And** the new project exists only once the card is saved, and pressing twice creates one. "Keep for later" and "Already done" keep the project too; "Delete" ignores it
- **And** if the chosen project is no longer active, nothing is saved, the card stays filled in, and it asks me to choose again
- **And** "Undo" reopens the card with the project I had chosen. It removes a project that card created, unless something else is in it or it was changed since
- **And** the next card starts at None

### AC-004.5 Stuck

- **Given** an active project
- **When** it has no Ready task, no With others task and nothing with a "bring back" date (dates arrive in 005)
- **Then** it's marked stuck in words as well as colour. It stops being stuck as soon as one of those exists
- **And** a project with only Later or Done tasks, or none, is stuck. Later and finished projects never are

### AC-004.6 What's next?

- **Given** the last thing moving a project
- **When** I tick it in Ready and its "Undo" goes
- **Then** Ready asks "What's next for (project)?" with a box and the places, "Project finished" and "Not now". A step added there joins the project
- **And** the question doesn't take the keyboard focus, move what I'm about to press, or cover what I'm typing. It's announced to screen readers
- **And** if several projects get stuck, it asks about one at a time. It doesn't ask if the project is already moving again
- **And** if I've left Ready by then, it never asks. The project shows as stuck. Ticking inside the project doesn't ask either, because "Add a step" is already there

### AC-004.7 Nothing is ready

- **Given** no Ready tasks and no loose ends, but a stuck project
- **When** I open Ready
- **Then** it names the stuck project first in the Projects list and leads to it. With loose ends it still offers sorting first

### AC-004.8 Finish and reopen

- **Given** an active project
- **When** I finish it while any task is Ready, With others or Later
- **Then** it says how many, and I choose "Mark them all done", "Keep them without a project" or "Cancel". With none unfinished it finishes at once
- **And** it's in Done for 90 days, where "Reopen" makes it active again. Tasks marked done stay done, and tasks kept without it stay without it
- **And** a finished project never holds unfinished tasks. Reopening or restoring one of its tasks as unfinished brings it back without a project, and says so

### AC-004.9 Move to Later and back

- **Given** an active project with tasks
- **When** I move it to Later
- **Then** its Ready, With others and Later tasks leave those lists and counts, and show only inside it. Its Done tasks stay in Done
- **And** "Make active", in the project or in Later, brings them back as they were, with the same place, name, handed-over day and order
- **And** reopening one of its Done tasks makes it Ready inside the project, and says it stays hidden until the project is active

### AC-004.10 Delete and restore

- **Given** a project with tasks
- **When** I delete it
- **Then** it says how many tasks it has, and how many of those are done, and I choose "Delete them too", "Keep them without a project" or "Cancel". With none it goes to Trash at once
- **And** tasks deleted with it are listed in Trash too, each saying which project it went with
- **And** restoring the project brings back the tasks deleted with it, except any restored or removed since. Tasks that were kept don't rejoin it
- **And** restoring a task while its project is in Trash or gone brings it back without one, and says so. If its place is gone it goes to Anywhere, and says so
- **And** after 30 days the project is deleted for good along with the tasks deleted with it, and no other task

### AC-004.11 A task's project

- **Given** a task that is Ready, With others, Later or Done
- **When** I open it
- **Then** I see its project and can change it to None or any active project. Its current one is always listed, even if it's in Later or finished
- **And** a loose end has no project until it's sorted

### AC-004.12 Two devices and trouble

- **Given** a slow or lost connection, or another device
- **When** I change a project
- **Then** a failed save keeps what I typed, says it wasn't saved and offers "Try again". Pressing twice, or trying again, does it once
- **And** a change that touches several tasks happens completely or not at all
- **And** different fields changed on two devices both survive. If the project's state changed elsewhere first, it says so, shows the current state and does nothing
- **And** a failed load keeps what was shown and says it may be out of date. With nothing loaded it says so and offers "Try again"

### AC-004.13 Nobody reaches anyone else's projects

- **Given** two accounts
- **When** one reads or changes the other's project, or puts its own task in it
- **Then** it gets the same "not found" as for something that doesn't exist, and nothing changes. The same attempt made directly with the product database role fails too

## Non-functional requirements

- Phone: a list, then the project's page, and Back returns to the list. Desktop: the list beside the project.
- G then P opens Projects, follows the existing switch, and is in the shortcut list.
- Ready still shows within 1 second with 2,000 tasks spread over 100 projects.
- The database change only adds. Every existing task stays as it is, with no project.
- Logs hold no project names or "Done when".
- Touch targets, contrast, keyboard order and screen-reader wording are as in 001 to 003.

## Out of scope

- An enforced order for steps, and projects inside projects.
- Creating a project from an open task. It can be made while sorting or on the Projects screen.
- Undo for finishing, moving or deleting a project. Each can be reversed from where it went.
- Notes on a project, searching or reordering projects, and finished projects older than 90 days, which are kept but not shown.
- Dates (005), and the weekly reset's project step (006).

## Open questions

None.
