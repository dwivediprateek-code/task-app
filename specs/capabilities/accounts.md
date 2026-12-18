# Accounts and sign-in

Covers: signing up, in and out, sessions, passwords, reset links, removing an account, and keeping accounts apart
Last changed by: 010-offline-and-home-screen

How this part of the product behaves today. Read this, not old feature folders, to learn current behaviour. Feature folders keep the history; this file keeps the present.

## Rules

### Sign up

An unused email and a password of 10 to 128 characters create the account with the five default places and the browser's time zone (UTC if unknown), all at once or not at all. A used email, whatever its capitals or spaces, offers sign-in; bad input is said beside the field and keeps what was typed; pressing twice creates one account. The person then lands on Ready.

From: AC-001.1, AC-002.11

### Sign in and out

The right details open the screen of this app whose link was opened, or Ready; links elsewhere are ignored. A wrong email and a wrong password get the same message after the same checking work. Signing in ends this browser's earlier session; signing out ends only that session on the server, the Back button doesn't show tasks again, and a failed sign-out says so with "Try again".

From: AC-001.2, AC-002.11

### Staying signed in

A session lasts 30 days from last use, where use is any request while the app is visible, noted at most once an hour. Expired sessions are deleted within a day.

From: AC-001.3

### Signing out with unsent thoughts

Signing out with thoughts not yet on the server asks "Stay signed in" or "Sign out and discard". Nothing leaves the device until the server confirms the sign-out; then waiting thoughts, refused thoughts and saved copies are all removed.

From: AC-001.11, AC-010.4

### Session ended, or another account

When sign-in, sign-up or a new-password link shows, it says how many thoughts are waiting, without naming the account. Signing in to the same account sends them; another account, or signing up, removes them from the device first. Offline, the form says "You're offline. Connect to sign in." and becomes usable within 60 seconds of the connection returning.

From: AC-001.11, AC-010.5

### Two accounts in one browser

A tab still showing the first account hides its tasks the next time it is used, says the browser is now on another account, and offers "Continue". This comes before every other rule about where a page leads. Nothing typed for one account is ever saved to another; the count of what "Continue" discards applies only when the device can't keep thoughts.

From: AC-001.12, AC-010.5

### Saved copies stay private

Every saved copy for an account is removed from the device when sign-out is confirmed, the server says the session ended, another account signs in or up, or the newest copy is over 30 days old. With no connection and no saved account, the app shows sign-in with no catch box.

From: AC-010.7

### Change the password

The current password and a new one of 10 to 128 characters change it; this device stays signed in and every other session ends, shown at their next request or within 60 seconds. Only the new password works afterwards, even one that was the same. A wrong current password or wrong length changes nothing and says why; 10 wrong current passwords in 15 minutes pause changes for 15 minutes.

From: AC-007.1, AC-007.2

### Pause after failed sign-in tries

After 10 failed tries for one email, further tries aren't checked for 15 minutes from the 10th, and the message gives the minutes left. Other emails, signed-in people and sign-up are unaffected. An email with no account behaves identically, concurrent tries check at most 10 passwords, and a restart doesn't end a pause.

From: AC-007.3

### Reset links

The owner's command prints one link for an email, says which copy (preview or live) and when it expires; a new link retires the old one and changes nothing else. Using it sets the password, ends earlier sessions, ends any pause and signs in on Ready, from any browser state. Only setting the password uses it up. A dead link says the same thing for every cause and changes nothing. Sign-in always says to ask whoever runs the app for a link.

From: AC-007.4, AC-007.5, AC-007.6, AC-007.7

### Remove an account

The owner's command names the copy and account, warns that everything goes for good, and asks for the email to be typed. Then the account and everything in it is removed together or not at all, open devices show sign-in within 60 seconds, and the email can sign up again empty.

From: AC-007.8

### Nobody reaches anyone else's data

Reading or changing another account's thought, task, place, project, date or reset by its ID gets the same "not found" as a missing record and changes nothing. The same attempt made directly with the product database role fails too; the product role can't read passwords or sessions, and the accounts role can't read tasks.

From: AC-001.4, AC-002.12, AC-004.13, AC-005.12, AC-006.15, AC-009.13
