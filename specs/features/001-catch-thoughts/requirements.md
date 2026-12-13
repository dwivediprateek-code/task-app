# 001 Catch thoughts

Status: Implementing
Implements: R-001 (sign up, in, out, sessions), R-002, R-003 (connected), R-004 (defaults), R-011 (both devices), N-001, N-002, N-003, N-006
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As someone with a full head, I want a private place to type every thought from my phone or desktop, so that I can stop carrying them around.

## Screens in this feature

| Screen | Holds |
|---|---|
| Sign up, Sign in | Email, password with "Show", and a link to the other one |
| Unsorted | The first screen until 002. The thoughts, newest first, each with its note behind "Note" if it has one |
| Settings | The account's email, the shortcut list with its switch, "Sign out" |

The box, its "Add" button and a menu with "Unsorted", its count and "Settings" are on both signed-in screens. Nothing from a later feature shows as a dead button.

## Details that are hard to change later

- **Email:** surrounding spaces of any kind are removed, then it's matched by its Unicode NFKC form in ordinary Unicode lower case, not case folding, so "ß" and "ss" differ. The server works this out in one place, never the database or the browser. It's well formed if it has one @, something on both sides, no spaces inside and at most 254 characters. Sign-up, sign-in and later the reset command share this one rule. Settings shows it as typed, without the spaces.
- **Password:** converted to Unicode NFKC, so the same password works from any keyboard, then hashed. Nothing else changes, so spaces count. Its length is counted after converting.
- **Time zone:** stored as a name the server knows, such as "Asia/Kolkata", never as a number of hours. Older names for the same zone, such as "Asia/Calcutta", are accepted.
- **Characters:** every limit counts Unicode code points, the same way on the device and the server.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop.

### AC-001.1 Create an account

- **Given** someone new on the private network
- **When** they enter an unused email and a password of 10 to 128 characters
- **Then** their account exists with the five default places and their browser's time zone, all saved together or not at all, they're signed in on Unsorted, and the sign-up page has said "Whoever runs this computer can read what you store here"
- **And** a used email, whatever its capitals or surrounding spaces, says so and offers sign-in
- **And** a badly formed email or a password of the wrong length says what is wrong beside the field, keeps what was typed, and creates nothing
- **And** pressing the button twice creates one account. If the browser gives no time zone the server knows, it's UTC

### AC-001.2 Sign in and out

- **Given** someone with an account
- **When** they enter the right details
- **Then** they're on the screen of this app whose link they opened, or Unsorted. Links to anywhere else are ignored. A wrong email and a wrong password give the same message, after the same password-checking work, which is tested by counting the work, not the time
- **And** signing in ends any session this browser already had. Opening sign-in or sign-up while signed in goes to Unsorted
- **And** signing out ends that session on the server, other devices stay signed in, and the Back button doesn't show the thoughts again
- **And** if signing out can't reach the server, it says they're still signed in and offers "Try again"

### AC-001.3 Stay signed in

- **Given** a signed-in person
- **When** they return within 30 days of last use, even after closing the browser
- **Then** they're still signed in, and the 30 days start again for both the session and its cookie. After 30 days unused they must sign in again, and the old session is deleted within a day
- **And** use is any request the app makes while visible. A hidden tab makes none. Use is noted at most once an hour, so a session may end up to an hour early, never late

### AC-001.4 Nobody sees anyone else's thoughts

- **Given** two accounts
- **When** one asks for, changes or creates a record using the other's ID, on any route
- **Then** they get the same "not found" as for a record that doesn't exist, and nothing changes
- **And** the same attempt made directly with the product database role returns and changes nothing, whether it names the wrong account or none
- **And** the product role can't read password hashes or sessions, and the accounts role can't read thoughts

### AC-001.5 Catch a thought

- **Given** a signed-in person on either screen, with up to 2,000 thoughts
- **When** they type a thought and press Enter, or tap or click Add
- **Then** within 200 ms the box clears and keeps focus, the count goes up by one, and the thought is at the top of Unsorted. It says "Saving" until the server has it, if that takes over a second
- **And** newest means last received by the server, and each device sends in the order things were added
- **And** spaces around a thought are removed. Input with nothing else does nothing, and Enter that only finishes a word in a Japanese, Chinese or similar keyboard doesn't add it

### AC-001.6 Long and pasted text

- **Given** text with several lines, or a first line over 500 characters
- **When** it's added
- **Then** the first 500 characters of the first line that isn't blank become the thought, and everything else goes to its note. What a person sees as one character, such as a flag, a family emoji or an accented letter, is never split. If it doesn't fit, all of it goes to the note. Windows, Mac and Linux line endings all count as new lines
- **And** if the note would pass 10,000 characters, nothing is added, the text stays in the box, and it says how much to remove

### AC-001.7 Nothing is lost or doubled

- **Given** a slow or broken connection
- **When** adding fails, gets no answer in 10 seconds, is tried again, or Enter is pressed twice
- **Then** the words stay visible beside the box as "Not saved", still counted, with "Try again", on both screens, until saved. Others can be added meanwhile
- **And** exactly one task exists for each thought. Typing the same words again on purpose makes a second one
- **And** closing or reloading the page with something unsaved asks first, where the browser allows it. iPhones don't

### AC-001.8 See it on the other device

- **Given** the app open on a phone and a desktop
- **When** a thought is added on one
- **Then** it appears in Unsorted on the other when that is returned to, or within 60 seconds while visible, without moving focus or clearing the box
- **And** if that check fails, the list already shown stays and says it may be out of date. If nothing has loaded yet, it says so and offers "Try again"

### AC-001.9 Both devices are complete

- **Given** a 360-pixel-wide phone and a 1280-pixel-wide desktop
- **When** someone does all of the above by touch only, then by keyboard only, then by mouse apart from typing
- **Then** everything works, nothing is hidden behind the phone keyboard, and N, G then U, and ? work on the desktop, but not while typing
- **And** the shortcut list shows only shortcuts that work so far, and can switch them all off on that device

### AC-001.10 Good neighbour

- **Given** the other apps on this computer
- **When** this app runs and its link is opened
- **Then** it listens only on 127.0.0.1, sends no HSTS or Clear-Site-Data header, uses its own cookie name, and the list of the other apps' Tailscale links is the same before and after, compared on this computer during validation
- **And** changes, including sign-up, sign-in and sign-out, are accepted only from this copy's own addresses, listed in its settings and matched exactly, port included. For the preview these are its link and `http://127.0.0.1:4310`. Any other address, including those apps, another name or number for this computer, or no address at all, is refused
- **And** the sign-in cookie always needs HTTPS. Safari therefore can't sign in at `http://127.0.0.1:4310`, only through the link, and the iPhone tests run over HTTPS

### AC-001.11 Signed out with something unsaved

- **Given** thoughts marked "Saving" or "Not saved"
- **When** the person signs out
- **Then** they're asked "Stay signed in" or "Sign out and discard"
- **And** if the session has ended instead, by running out or by signing out in another tab, sign-in opens without reloading the page. Above the form it says how many are waiting, that signing in to the same account saves them, and that signing in to another discards them. Then it does that, saving each once

### AC-001.12 Two accounts in one browser

- **Given** two tabs on one account, and the second tab then signs out and in to another
- **When** the first tab is returned to, or does anything, including signing out
- **Then** it hides the first account's thoughts, says this browser is now signed in to another account, and offers "Continue", which opens that other account. What was asked for isn't done
- **And** this comes before every other rule about where a page leads. If the browser is back on the first account by then, the first tab carries on and its unsaved thoughts can be saved
- **And** if the first tab has unsaved thoughts, it says how many "Continue" will discard. Nothing typed for one account is ever saved to the other

## Non-functional requirements

- Touch targets are at least 44 by 44 pixels, and automated accessibility checks pass. Errors and "Not saved" are announced to screen readers.
- Password managers and pasting work in both password boxes.
- Words are shown as plain text and never run as code.
- Logs hold no words, notes, emails, passwords or cookies. Cookies from the other apps on this computer are ignored.
- With 2,000 thoughts, Unsorted shows within 1 second on the owner's phone.
- An independent review covers sign-in and account separation before the owner is asked to merge.

## Out of scope

- Sorting, editing, deleting or finishing a thought, and the Ready screen (002, 003). Until then a mistaken thought stays.
- Password change, the pause after failed tries and the reset link (007). Until then a forgotten password means a new account, and tries aren't limited. Only pretend thoughts exist by then.
- Changing the time zone or places (009).
- Catching offline (010). Until then closing the app loses a thought marked "Not saved".

## Open questions

None.
