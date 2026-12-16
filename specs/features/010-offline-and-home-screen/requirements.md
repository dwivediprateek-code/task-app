# 010 Offline and Home Screen

Status: Implementing
Implements: R-001 (signing in and out with thoughts waiting), R-002, R-003 (offline), R-011 (offline reading, Home Screen), N-001, N-002, N-006
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works. Choices made while drafting and after the independent review are D-104 to D-116 in the [decision log](../../interview/decision-log.md). Where this file changes a criterion of feature 001, it says so, and this file wins.

## Story

As someone whose best thoughts come away from a signal, I want to catch them anyway, so that I never think "I'll add it later".

## Words used here

- **Connection problem:** a request that fails to arrive, gets no answer in 10 seconds, gets an answer that isn't from this app (such as a Wi-Fi sign-in page), or gets a server error. The browser's own "online" flag is only a hint to try sooner (D-104, D-112).
- **Refused:** the app answered that it won't take this thought, for a reason other than the session. Rare, such as an ID that belongs to another account (ADR 0004).
- **Offline:** the state after a connection problem, until the next answer from the app. It is the same on every screen.
- **Waiting thought:** a thought kept on the device that the server doesn't have yet, because of a connection problem.
- **Saved copy:** the data this browser last loaded for a screen, for the signed-in account (D-114).

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-010.1 Catch offline

- **Given** someone signed in on this browser, with the app open or opened with no connection, on any screen that has the catch box, including one never loaded before
- **When** they add a thought
- **Then** within 200 ms the box clears and keeps focus, the Unsorted count goes up by one, and the thought is at the top of Unsorted marked "Waiting to send"
- **And** every thought is written to the device as it's added, before it's sent, so closing the app, the tab or the phone at any moment never loses it (D-113)

### AC-010.2 Send once, in order

- **Given** waiting thoughts on a device
- **When** the app is next open and gets an answer, including in two tabs at once, or the connection drops halfway through sending
- **Then** each appears in Unsorted exactly once, and they reach the server oldest first, so Unsorted keeps them newest first as caught. Only one tab sends at a time, and every tab drops the mark when a thought is sent
- **And** sending starts within 5 seconds of any answer from the app, the app coming back to the front, or the browser saying it's online. While offline and visible, the app checks at least every 60 seconds, even with nothing waiting

### AC-010.3 Waiting and refused thoughts are visible

- **Given** waiting or refused thoughts
- **When** I look at any screen with the catch box, Unsorted, or Settings
- **Then** beside the box one line says "2 thoughts waiting to send". Unsorted lists each first, newest first, with "Waiting to send". The count includes them. Settings says "2 thoughts waiting to send", and nothing when there are none
- **And** a refused thought shows beside the box as "Not saved" with "Try again" and "Remove", as in AC-001.7. Later thoughts still send. "Remove" asks first, then deletes it from the device, and works offline (D-112)
- **And** "Start sorting" counts only thoughts the server has

This replaces AC-001.7's "Not saved" for connection problems, and its warning before closing the page, which now shows only when the device can't keep thoughts (AC-010.8).

### AC-010.4 Signing out

- **Given** waiting or refused thoughts
- **When** I sign out
- **Then** I'm asked "Stay signed in" or "Sign out and discard", as in AC-001.11
- **And** nothing is removed from the device until the server confirms the sign-out, or says the session had already ended. Then waiting thoughts, refused thoughts and saved copies are all removed. With no connection, sign-out says I'm still signed in and offers "Try again", as in AC-001.2 (D-107)

### AC-010.5 Session ended, or another account

- **Given** waiting thoughts, and the server says this browser is no longer signed in (expired, or ended by a password change or in another tab)
- **When** sign-in, sign-up or a new-password link shows, online or offline
- **Then** above the form it says "1 thought is waiting. Sign in to the same account to send it. Signing in to another account discards it." It never names the account
- **And** signing in, or setting a new password, for the same account sends them. Signing in to another account, setting another account's password, or signing up removes them from the device first, and that account never sees or sends them (D-106, D-115)
- **And** offline, the form says "You're offline. Connect to sign in.", can't be sent, and becomes usable by itself within 60 seconds of the connection coming back

All tabs share one set of waiting thoughts, so AC-001.12's count of what "Continue" discards applies only when the device can't keep thoughts.

### AC-010.6 Read offline

- **Given** a screen with a saved copy
- **When** I open it offline, or the connection drops while it's open
- **Then** I see the saved copy with one line at the top: "Offline. As of 10:42. You can still catch thoughts." The time is when this screen was last loaded, in my account's time zone, with the day if it isn't today ("As of Mon 14 Dec, 10:42"). Dates on the screen read as they did then
- **And** the app opens from its saved copy at once, and checks the server behind it. Controls work normally until a connection problem (D-114)
- **And** offline, everything that would change something on the server is off: ticking, sorting, the weekly reset, saving a task, project or place, and server-backed Settings. Those controls stay reachable by keyboard, are announced as unavailable, and pressing or tapping one points to the offline line. Task and project fields are read-only. The shortcut switch and the Home Screen steps still work
- **And** sorting and the weekly reset say "Sorting needs a connection" or "The weekly reset needs a connection"
- **And** a screen with no saved copy says "Not saved on this device yet. Connect to open it." and keeps the catch box. Unsorted with no saved copy still lists waiting thoughts, under that line
- **And** when the app answers again, the line goes and the screen refreshes in place. The box, and anything typed elsewhere, is kept
- **And** this replaces AC-001.8's "may be out of date" notice for connection problems

### AC-010.7 Saved copies stay private

- **Given** saved copies on a device
- **When** sign-out is confirmed, the server says the session has ended, another account signs in or signs up, or the newest saved copy is over 30 days old
- **Then** every saved copy for that account is removed from the device. Waiting thoughts follow AC-010.5 instead
- **And** with no connection and no saved account on the device, the app shows sign-in as in AC-010.5, with no catch box

### AC-010.8 The device can't keep data

- **Given** a browser that can't write to its storage (blocked, full, or some private windows)
- **When** I catch a thought
- **Then** it works as in feature 001, and beside the box one line says "This browser can't keep unsent thoughts. Keep the app open until they're sent." It shows once each time the app is opened, until they're sent
- **And** if storage is full, saved copies are removed first to make room for thoughts

### AC-010.9 Home Screen

- **Given** an iPhone with Safari or an Android phone with Chrome
- **When** I follow the steps under "Add to Home Screen" in Settings
- **Then** an icon named "Task app" appears, and it opens the app without browser bars, keeping the phone's own status bar, on Ready, or where I was if the phone kept it open
- **And** Settings shows the steps for the device I'm on (iPhone, Android, or "Chrome and Edge on a computer can install it from the address bar"), and "You're using the Home Screen app" when opened from the icon. The exact menu names are checked on real phones during validation
- **And** opening it from the icon with no connection opens the app as in AC-010.6

### AC-010.10 Updates

- **Given** a new version of the app on the server
- **When** a tab loads from scratch, or comes back to the front with nothing unsaved in any tab: nothing typed, no card or form with changes, no open question, no Undo showing, and no thought held only in memory
- **Then** it switches to the new version as a whole. A tab never runs part old and part new, and the old version's files stay until no tab uses them. Otherwise a quiet line says "A new version is ready" with "Reload" (D-108)
- **And** waiting thoughts and refused thoughts written by an older version are read by the newer one without loss, and the newer server still accepts thoughts sent by an older version. Saved copies may be dropped and loaded again

## Non-functional requirements

- **Speed (N-001):** offline, Ready shows from its saved copy within 1 second of opening the app on the owner's phone, with 2,000 tasks. A thought caught offline is confirmed within 200 ms.
- **Access (N-002):** the offline line, "Waiting to send" and the storage warning are text, announced politely to screen readers, and never colour alone.
- **Browsers (N-006):** works in all of them. Home Screen install is checked on iPhone Safari and Android Chrome.
- **Privacy:** saved copies and waiting thoughts hold task words. They're kept only in this site's own browser storage, labelled with their account, never in logs, and removed as in AC-010.4, AC-010.5 and AC-010.7. The app's offline files hold no account data.
- **Tested:** with the connection cut before, during and after sending, with two tabs, across a version change, with storage blocked, and on the owner's own iPhone from the Home Screen.
- **No outside plugin** (D-048): the offline files and the Home Screen details are our own code, with `idb` for storage, already installed. Their address and the stored thoughts are fixed by [ADR 0010](../../../docs/adr/0010-offline-files-and-device-thoughts.md).

## Out of scope

- Sorting, ticking, editing or anything else on the server while offline (D-035).
- Sending while the app is closed, which iPhones don't allow.
- Keeping half-typed changes on a task or card if the app closes while offline.
- A browser that clears this site's storage by itself, including private windows that clear it on close. A Home Screen icon and the "Waiting to send" mark lower the risk (risk 7).
- Moving waiting thoughts between browsers on one phone, such as from Safari to the Home Screen app, which may keep separate storage.
- The device's own clock as the "caught" time: a thought counts as caught when the server gets it (D-105).
- Notifications, badges on the icon, and dark mode.

## Open questions

None.
