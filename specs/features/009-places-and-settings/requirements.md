# 009 Places and settings

Status: Draft
Implements: R-004, R-009 (time zone), R-010 (reset day), N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with my own routines, I want to shape the places and reset day, so that the app fits my life and not the other way round.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-009.1 Change places

- **Given** between 1 and 8 places
- **When** I add, rename, recolour or reorder them
- **Then** Ready and the sorting card follow. Names are 1 to 20 characters and unique ignoring case, and two places can't share a colour

### AC-009.2 Delete a place

- **Given** a place with tasks, including ones in Done, Later and Trash
- **When** I delete it
- **Then** I'm told how many tasks move to Anywhere first, then they move

### AC-009.3 Anywhere stays

- **Given** the place called Anywhere
- **When** I try to rename or delete it
- **Then** I can't, and the app says why. I can still recolour and move it

### AC-009.4 Change the time zone

- **Given** dated tasks
- **When** I choose another time zone
- **Then** due and bring-back days stay the same dates, and "today" follows the new zone

### AC-009.5 Change reset day

- **Given** a reset week under way
- **When** I choose another day
- **Then** the current week runs until the new day next comes round, past weeks keep their dates, and a week already counted isn't counted twice

## Non-functional requirements

- Reordering works by buttons as well as dragging.

## Out of scope

- More than 8 places, and custom colours.

## Open questions

1. Two places can't share a colour, so swapping two colours would take three steps. **My pick:** choosing a colour in use offers to swap them.
