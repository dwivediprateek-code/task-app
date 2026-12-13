# 007 Account safety

Status: Draft
Implements: R-001 (password change, pause, reset link), permissions (remove an account), N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone who keeps everything in this app, I want to change my password or get back in if I forget it, so that I'm never locked out and nobody else gets in.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-007.1 Change the password

- **Given** a person signed in on two devices
- **When** they enter their current password and a new one
- **Then** it changes, the device in use stays signed in and the other is signed out. A wrong current password changes nothing

### AC-007.2 Pause after failed tries

- **Given** 10 failed tries for one email in 15 minutes
- **When** another is made, even with the right password
- **Then** sign-in for that email pauses for 15 minutes and says so, then the count starts again. People already signed in aren't affected, and an email with no account behaves the same

### AC-007.3 Reset link

- **Given** a forgotten password, and someone with access to the computer
- **When** they run the command for that email
- **Then** it prints a link that works once within 1 hour, sets a new password and ends all other sessions. A used, old or wrong link says it no longer works

### AC-007.4 Help on the sign-in page

- **Given** someone who forgot their password
- **When** they look at sign-in
- **Then** it says "Ask whoever runs this app for a reset link"

### AC-007.5 Remove an account

- **Given** someone with access to the computer
- **When** they run the remove command and confirm by typing the email
- **Then** the account and everything in it are gone, and no other account changes

## Non-functional requirements

- An independent security review happens before the owner is asked to merge.
- Reset links never appear in logs, and the link's secret part isn't sent on to other sites.

## Out of scope

- Email, two-step sign-in, and removing an account from inside the app (D-029).

## Open questions

None.
