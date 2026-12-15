# 007 Account safety

Status: Implementing
Implements: R-001 (password change, pause, reset link), permissions (remove an account), N-002
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone who keeps everything in this app, I want to change my password or get back in if I forget it, so that I'm never locked out and nobody else gets in.

## Screens in this feature

| Screen | What changes |
|---|---|
| Settings | "Change password" under the email. It opens two boxes: current password and new password, each with "Show" |
| Sign in | "Forgot your password? Ask whoever runs this app for a reset link." Also the pause message |
| Choose a new password | New. Opened only by a reset link. Shows the account's email and one new password box |

The two commands have no screen. They run on the computer that runs the app.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop. Emails and passwords follow the matching rules in ADR 0008 everywhere, commands and counts of failed tries included, so capitals, spaces or another keyboard never start a new count.

### AC-007.1 Change the password

- **Given** a person signed in on two devices
- **When** they enter their current password and a new one of 10 to 128 characters
- **Then** it changes, the boxes empty, and it says "Password changed. Your other devices are signed out."
- **And** the device in use stays signed in. Every other session of that account ends, and those devices show sign-in at their next request, or within 60 seconds while visible. Thoughts they hold unsaved wait there, as when a session runs out in AC-001.11. A save already being handled finishes
- **And** from then on only the new password signs in. A sign-in with the old password that was under way during the change leaves no session behind, and says the email and password don't match
- **And** the new password may be the same as the current one. It still ends the other sessions

### AC-007.2 A password change that doesn't work

- **Given** the two boxes
- **When** the current password is wrong, or the new one has the wrong length
- **Then** nothing changes, no device is signed out, and it says what is wrong beside that box and keeps what was typed. The length is checked first, so a new password of the wrong length is never a try at the current one
- **And** pressing twice before the answer comes sends it once. If no answer arrives, it says the password may already have changed, and to try the new one as the current password. Sending again is a new try
- **And** after 10 wrong current passwords in 15 minutes for one account, changing it pauses for 15 minutes, even with the right one, and says so. Every other rule of the pause in AC-007.3 is the same, and a successful change starts the count again. This count is separate from sign-in's, so neither can pause the other

### AC-007.3 Pause after failed tries

- **Given** 10 failed tries to sign in to one email within the last 15 minutes, from any devices
- **When** another is made, even with the right password
- **Then** it isn't checked, and it says "Too many tries for this email. Try again in 15 minutes.", with the minutes left, rounded up
- **And** the pause runs for 15 minutes from the 10th failed try, whose own answer already says so. Tries during it don't make it longer. Afterwards the count starts again from none. Signing in with the right password also starts it again
- **And** other emails, people already signed in and creating an account aren't affected
- **And** an email with no account behaves the same in every way, so the pause doesn't show who has an account. A badly formed email is never counted, because it can't have one
- **And** many tries for one email sent at the same moment get no more than 10 passwords checked, and restarting the app doesn't end a pause

### AC-007.4 Make a reset link

- **Given** a forgotten password, and someone with access to the computer
- **When** they run the command for that email
- **Then** it says which copy of the app it's for, preview or live, and prints one link that opens on the person's own phone and desktop, and when it stops working
- **And** an email with no account says so and prints no link
- **And** a new link makes any earlier one for that account stop working. Making a link changes nothing else: the old password and all sessions still work

### AC-007.5 Use a reset link

- **Given** a link made less than 1 hour ago
- **When** the person opens it and chooses a new password of 10 to 128 characters
- **Then** the new password is set, all that account's earlier sessions end, and they're signed in on this device, on Ready. A sign-in with the old password under way at that moment leaves no session behind, as in AC-007.1
- **And** if the password is changed in Settings at the same moment, one happens first, and the other is told its link or its current password no longer works
- **And** any pause for that email ends, for sign-in and for changing the password
- **And** only setting the password uses the link up. Opening it, a message app fetching a preview of it, or choosing a password of the wrong length doesn't
- **And** it works whether the browser is signed out, signed in to that account or signed in to another. In the last case, tabs open on the other account behave as in AC-001.12. Tabs open on the same account carry on, and their unsaved thoughts are saved
- **And** reloading the page, or leaving it for a password manager and coming back, keeps the link working in that tab. The page has no catch box

### AC-007.6 A link that no longer works

- **Given** a link that is used, 1 hour old or more, replaced by a newer one, mistyped, or for a removed account, or whose account has changed its password since
- **When** it's opened, or the new password is sent
- **Then** it says "This link no longer works. Ask whoever runs this app for a new one.", the same for every cause, offers sign-in, and changes nothing
- **And** if two devices use one link at the same moment, one password is set and the other device is told this
- **And** if no answer arrives after sending, it says the password may already be set, and offers "Try again" and sign-in

### AC-007.7 Help on the sign-in page

- **Given** someone who forgot their password
- **When** they look at sign-in
- **Then** it says "Forgot your password? Ask whoever runs this app for a reset link.", always, not only after a failed try

### AC-007.8 Remove an account

- **Given** someone with access to the computer
- **When** they run the remove command for an email
- **Then** it says which copy of the app it's for, names the account, says that everything in it goes for good, and asks them to type the email
- **And** once typed correctly, the account, its tasks, projects, places, resets, sessions, reset links and failed tries are gone, all together or not at all. No other account changes
- **And** anything else typed, or stopping the command, removes nothing. An email with no account says so
- **And** a device still open on that account shows sign-in at its next request, or within 60 seconds while visible. The email can be used to sign up again, and starts empty
- **And** a sign-in under way during the removal says the email and password don't match

## Non-functional requirements

- An independent security review happens before the owner is asked to merge.
- Passwords, reset links and emails never appear in the app's logs. The link's secret is as long and random as a session's (256 bits), is stored only as a hash, is never part of an address the server receives, and leaves the address bar once the page has read it, so it isn't sent on to other sites or left in the browser's history.
- Failed tries are stored without the email in readable form, and deleted within a day.
- The database change only adds. Existing accounts, passwords and sessions keep working.
- Password managers can fill and save in every box, and know which account it's for. Pasting works.
- Results and errors are announced to screen readers. Touch targets, contrast and keyboard order are as in 001.
- Both commands work whether the app is running or stopped, as long as its database is running.

## Out of scope

- Email, two-step sign-in, and removing an account from inside the app (D-029).
- Changing the account's email.
- A list of signed-in devices, or "Sign out everywhere". Changing the password does that.
- Checking new passwords against lists of leaked ones.
- Undoing a removal. Copies of the database made by 008 keep a removed account until they're replaced.

## Open questions

None.
