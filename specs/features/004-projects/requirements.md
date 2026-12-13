# 004 Projects

Status: Draft
Implements: R-005 (project), R-006 (what's next), R-007, R-008 (projects in Later and Trash), N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with bigger things to finish, I want to group tasks and see what has stopped moving, so that nothing stalls without my noticing.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-004.1 Create and edit

- **Given** the Projects screen
- **When** I add a project with a name and perhaps "Done when"
- **Then** it's listed, I can edit it, and two may share a name. "Add a step" makes a Ready task and asks for a place

### AC-004.2 Choose a project while sorting

- **Given** a card
- **When** I choose None, an active project or a new one, and file it
- **Then** the task joins it. A new one starts with the original words as its name, and exists only once the card is filed. Undo removes it again if nothing else is in it

### AC-004.3 Stuck

- **Given** an active project
- **When** it has no Ready task, no With others task and nothing with a "bring back" date
- **Then** it's marked stuck in words as well as colour. It stops being stuck as soon as one of those exists

### AC-004.4 What's next?

- **Given** the last thing moving a project
- **When** I tick it and the 5 seconds pass
- **Then** the app asks "What's next for (project)?" with a box and places, "Project finished" and "Not now"

### AC-004.5 Finish and reopen

- **Given** a project with unfinished tasks
- **When** I finish it
- **Then** I choose to mark them all done or keep them without a project. I can reopen it later

### AC-004.6 Move to Later

- **Given** an active project with tasks
- **When** I move it to Later, then make it active again
- **Then** its tasks leave Ready and With others and show only inside it, then come back as they were

### AC-004.7 Delete and restore

- **Given** a project with tasks
- **When** I delete it
- **Then** I choose whether its tasks go too. Restoring brings back the ones deleted with it. Restoring a task whose project is gone brings it back without one, and says so

## Non-functional requirements

- Phone: a list, then the project's page. Desktop: the list beside the project.
- G then P opens Projects.

## Out of scope

- An enforced order for steps, and projects inside projects.

## Open questions

1. When the 5 seconds pass after I've gone to another screen, should "What's next?" still appear? **My pick:** no. The project simply shows as stuck, because a question that pops up elsewhere interrupts.
