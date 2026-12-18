# Catching thoughts

Covers: the catch box, sending thoughts to the server, and what happens when that fails
Last changed by: 010-offline-and-home-screen

How this part of the product behaves today. Read this, not old feature folders, to learn current behaviour. Feature folders keep the history; this file keeps the present.

## Rules

### Catch a thought

Enter, or Add, clears the box within 200 ms, keeps focus, raises the Unsorted count and puts the thought at the top of Unsorted. It is written to the device before it's sent, so closing the app at any moment never loses it, and it shows "Waiting to send" until the server has it. Spaces around it are removed, empty input does nothing, and Enter that only finishes an input-method word doesn't add.

From: AC-001.5, AC-010.1

### Long and pasted text

The first 500 characters of the first non-blank line become the thought and the rest goes to its note, never splitting a visible character. If the note would pass 10,000 characters, nothing is added and the box says how much to remove.

From: AC-001.6

### Send once, in order

Waiting thoughts reach the server oldest first and each exactly once, even with two tabs or a dropped connection; only one tab sends at a time. Sending starts within 5 seconds of any answer from the server, the app returning to the front, or the browser going online, and the app checks at least every 60 seconds while offline and visible. Typing the same words again on purpose makes a second task.

From: AC-001.7, AC-010.2

### Waiting and refused thoughts are visible

Beside the box one line counts thoughts waiting to send; Unsorted lists them first, and Settings counts them. A thought the server refuses shows as "Not saved" with "Try again" and "Remove" ("Remove" asks first), and later thoughts still send. "Start sorting" counts only thoughts the server has.

From: AC-001.7, AC-010.3

### A device that can't keep data

If the browser can't store thoughts, catching works without the device copy, a line says to keep the app open until they're sent, and closing the page with unsent thoughts asks first where the browser allows. If storage is full, saved copies are removed first to make room for thoughts.

From: AC-001.7, AC-010.8

### See it on the other device

A thought added on one device appears in Unsorted on the other when it's returned to, or within 60 seconds while visible, without moving focus or clearing the box.

From: AC-001.8
