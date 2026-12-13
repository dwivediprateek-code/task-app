# 001 Catch thoughts

Status: Draft
Implements: R-001 (sign up, in, out, sessions), R-002, R-003 (connected), R-004 (defaults), R-011 (both devices), N-001, N-002, N-003, N-006
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with a full head, I want a private place to type every thought from my phone or desktop, so that I can stop carrying them around.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-001.1 Create an account

- **Given** someone new on the private network
- **When** they enter an unused email and a password of 10 to 128 characters
- **Then** their account exists with the five default places and their browser's time zone, they're signed in, and the sign-up page has said that whoever runs the computer can read the database. A used email, whatever its capitals or surrounding spaces, says so and offers sign-in

### AC-001.2 Sign in and out

- **Given** someone with an account
- **When** they enter the right details
- **Then** they're in. A wrong email and a wrong password give the same message and take about the same time. Signing out ends that session on the server

### AC-001.3 Stay signed in

- **Given** a signed-in person
- **When** they return within 30 days of last use
- **Then** they're still signed in. After 30 days unused they must sign in again

### AC-001.4 Nobody sees anyone else's thoughts

- **Given** two accounts
- **When** one asks for, changes or creates a record using the other's ID, on any route
- **Then** they get the same "not found" as for a record that doesn't exist. The same attempt made directly with the product database role returns nothing

### AC-001.5 Catch a thought

- **Given** a signed-in person on any screen
- **When** they type a thought and press Enter, or tap Add on a phone
- **Then** it's confirmed within 200 ms, the Unsorted count goes up by one, and the box clears and keeps focus so another can follow. Blank input does nothing

### AC-001.6 Long and pasted text

- **Given** text with several lines, or a first line over 500 characters
- **When** it's added
- **Then** the first 500 characters of the first line become the thought, and everything else goes to its note

### AC-001.7 Nothing is lost or doubled

- **Given** a slow or broken connection
- **When** adding fails, is tried again, or Enter is pressed twice
- **Then** the words stay on screen with "Try again" until saved, and exactly one task exists for each thought

### AC-001.8 See it on the other device

- **Given** the app open on a phone and a desktop
- **When** a thought is added on one
- **Then** it appears in Unsorted on the other when that is returned to, or within 60 seconds while visible

### AC-001.9 Both devices are complete

- **Given** a 360-pixel-wide phone and a 1280-pixel-wide desktop
- **When** someone does all of the above by touch only, then by keyboard only
- **Then** everything works, nothing is hidden behind the phone keyboard, and N, G then U, and ? work on the desktop, but not while typing

### AC-001.10 Good neighbour

- **Given** the other apps on this computer
- **When** this app runs and its link is opened
- **Then** it listens only on 127.0.0.1, sends no HSTS or Clear-Site-Data header, uses its own cookie name, and the other apps' links are unchanged

## Non-functional requirements

- Touch targets are at least 44 by 44 pixels, and automated accessibility checks pass.
- Logs hold no words, notes, emails, passwords or cookies.
- An independent review covers sign-in and account separation before the owner is asked to merge.

## Out of scope

- Sorting or editing a thought, and the Ready screen (002, 003). Until 002, Unsorted is the first screen.
- Password change, the pause after failed tries and the reset link (007).
- Catching offline (010). Until then a failed thought stays in the box, and closing the app loses it.

## Open questions

None.
