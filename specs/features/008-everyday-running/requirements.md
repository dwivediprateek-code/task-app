# 008 Everyday running

Status: Draft
Implements: N-001, N-003, N-004, N-005, N-006, N-007
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As the owner, I want the real app always there at one address, so that I can rely on it and start counting weeks.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-008.1 One lasting address

- **Given** the owner's phone and desktop on the private network
- **When** they open the live link
- **Then** the app loads over HTTPS from its own database, separate from the preview. Every other app's link is the same as before, checked by comparing the list

### AC-008.2 It stays up

- **Given** the live app
- **When** the app or its database crashes, or the computer restarts
- **Then** it's back within a minute of the computer being ready, without anyone signing in to the computer, and no saved task is lost

### AC-008.3 A copy before each change

- **Given** a new version that changes the database
- **When** it's installed
- **Then** a copy is made and checked first. If the copy fails, nothing changes

### AC-008.4 Going back

- **Given** a new version that fails to start
- **When** the update runs
- **Then** the previous version is running again with the data as it was, and the owner is told

### AC-008.5 Nothing tied to this computer

- **Given** a clean machine or container
- **When** the app is started with different settings for address, ports, database and folders
- **Then** it works with no change to the code

## Non-functional requirements

- Database copies can be read only by the owner's user on this computer, and the last 10 are kept.
- Starting, stopping, updating and viewing logs are each one command.

## Out of scope

- Copies on another disk or service (D-042).
- Moving to a hosted server.

## Open questions

1. The live app needs folders, a background service and a container outside this repository. **My pick:** yes, all named `taskapp-`. I'll list them for approval with the plan.
