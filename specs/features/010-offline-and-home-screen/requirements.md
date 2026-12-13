# 010 Offline and Home Screen

Status: Draft
Implements: R-003 (offline), R-011 (offline reading, Home Screen), N-002, N-006
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone whose best thoughts come away from a signal, I want to catch them anyway, so that I never think "I'll add it later".

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-010.1 Catch offline

- **Given** the app open with no connection, or opened from the Home Screen without one
- **When** I add a thought
- **Then** it's kept on the device, counted and marked "Waiting to send"

### AC-010.2 Send once

- **Given** waiting thoughts
- **When** the app is next open and connected, perhaps in two tabs
- **Then** each appears in Unsorted exactly once, in the order I added them

### AC-010.3 Sign-out and other people

- **Given** waiting thoughts on a device
- **When** I sign out
- **Then** I'm asked "Stay signed in" or "Sign out and discard". If the session ran out, they wait for the same account, and a different account never sees or sends them

### AC-010.4 Read offline

- **Given** lists I've loaded before
- **When** I open the app with no connection
- **Then** I see them read-only with "As of 10:42", and controls that can't work are off and say why. Signing out removes them from the device

### AC-010.5 Home Screen

- **Given** an iPhone or Android phone
- **When** I follow the steps in Settings
- **Then** the app opens from its own icon without browser bars, and an update never leaves me on a broken mix of old and new

## Non-functional requirements

- Tested with the connection cut while sending, and on the owner's own iPhone.
- No outside plugin for the offline part (see the [tech stack](../../tech-stack.md)).

## Out of scope

- Sorting or editing offline (D-035).
- Sending while the app is closed, which iPhones don't allow.

## Open questions

None.
