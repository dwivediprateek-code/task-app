# 011 New look

Status: Done
Implements: R-011 (look, layout and light or dark), N-002, N-001 (font loading)
Devices: phone, desktop

The owner chose "Studio with Poster colours" on 16 December 2026 (D-120), replacing D-026. The picture is [new-look.html](../../product/design/new-look.html), sections "Light and dark toggle" (the sliding switch), "B+A" and "Dark mode". The tokens and layout are in [screens](../../product/screens.md). Choices made while drafting are D-121 to D-125 in the [decision log](../../interview/decision-log.md).

This feature changes how every screen looks, and where the menu sits. It adds one switch, beside the catch box, which chooses light or dark on each device. Apart from that it changes no behaviour, no data and no words, except where a criterion below says so. Where the picture shows words the app doesn't have, such as the date line under "Ready" or "1 of 5", the app's own words win.

## Story

As someone who gave up on other to-do apps, I want this one to look calm and cheerful, by day and at night, so that I enjoy opening it every day.

## Acceptance criteria

### AC-011.1 One look on every screen

- **Given** any screen, signed in or not, on a phone or a desktop, online or offline
- **When** it opens
- **Then** all text is Plus Jakarta Sans served by the app, ink `#1B2938` on white, and the page asks no other website for anything
- **And** sign in, sign up and "Choose a new password" use the same font and buttons as the rest, with no fallback font showing once the page has loaded
- **And** offline, including from the Home Screen icon, the font still shows, because the app keeps it with its other files (ADR 0010)

### AC-011.2 Menu on a desktop

- **Given** a window 720 pixels wide or more, signed in
- **When** any screen with the menu opens
- **Then** the menu is a column on the left with Ready, Unsorted, Projects and More, each an icon and its word, and Unsorted shows its count in a small pill
- **And** the current one has a white raised background and bold words, so it isn't marked by colour alone, and is announced as the current page. On the screens reached from More (its lists, Weekly reset and Settings), More is the current one (D-137)
- **And** the catch box sits across the top of the content beside the menu, with the Not saved strip, offline line and update notice under it
- **And** Tab reaches the menu, then the catch box, then the screen, in that order. Every shortcut works as before

### AC-011.3 Menu on a phone

- **Given** a screen under 720 pixels wide, signed in
- **When** any screen with the menu opens
- **Then** the menu is a bar fixed to the bottom with the same four items, an icon above each word, and Unsorted's count as a badge, each at least 44 by 44 pixels and clear of the iPhone's home bar
- **And** the catch box is at the top, and the screen scrolls between the two without hiding anything under the bar
- **And** while the keyboard is open, the bar never covers the box being typed in or the screen's main button
- **And** sorting and a weekly reset step still fill the screen with no menu and no catch box, as in AC-002.1 and R-010

### AC-011.4 Ready

- **Given** ready tasks in several places
- **When** I open Ready
- **Then** each place is a card filled with its full colour, with its name in bold and its count in a white pill: columns on a desktop, stacked bands on a phone with one open, as now
- **And** each task has a round tick box about 22 pixels across inside a tap area of at least 44 by 44, its words, its project in ink, not grey, and a due or overdue date as a small ink tag with white words, so every text on colour meets 4.5 to 1
- **And** a ticked task shows a filled ink circle with a white tick and struck-through words, as well as the words it shows now, within 150 ms of the tap or key
- **And** on a phone the cards keep a 16 pixel margin from the screen's edges
- **And** five places fit side by side at 1280 pixels beside the menu, and more scroll sideways, by keyboard too (AC-002.7)
- **And** the empty states, the reset line and "What's next for…?" keep their words and use the same cards and buttons

### AC-011.5 Sorting a loose end

- **Given** loose ends to sort
- **When** a card opens
- **Then** it shows a thin progress bar beside the words it shows now ("4 more after this"), the thought, the First step box, Who as a two-part switch, and the places as tiles in their full colours
- **And** the chosen place has an ink ring and a tick mark and is announced as selected, so it isn't shown by colour alone
- **And** "File it", Skip and More actions sit in a bar at the foot of the card. On a phone the bar stays at the bottom of the screen within thumb reach, with "File it" the widest. On a desktop the card is one column, at most about 40 characters of input wide, with the bar under it
- **And** a missing field, saving, failed, already sorted and all sorted keep their words and show in the new style, with coral and words for anything that needs attention

### AC-011.6 Rows, links and buttons

- **Given** any list (Unsorted, Projects, More, With others, Later, Coming back, Done, Trash) or any button
- **When** I look at it
- **Then** nothing is underlined except a link inside a sentence, and no link shows the browser's default blue
- **And** a row that opens something is one target across its whole width, at least 44 pixels tall, with a hover look for the mouse and a pressed look for touch
- **And** buttons come in two kinds: main (filled ink) and quiet (white, outlined), with rounded corners, and a disabled button looks disabled
- **And** every control has a visible focus ring, 3 pixels of ink in light mode and of light text colour in dark mode, that is never hidden

### AC-011.7 The other screens

- **Given** Projects, a project, a task, More, Weekly reset and its steps, Settings, sign in, sign up and "Choose a new password"
- **When** each opens, on a phone and on a desktop
- **Then** each uses the same type sizes, cards, rows, fields and buttons as Ready and sorting, with no layout of its own that the others don't share
- **And** Settings groups each section in a card, and the shortcut list stays as it is (tidied later, in the v1 polish: D-136)
- **And** on a desktop the project page and task panel keep their places beside the list, as now

### AC-011.8 Hard cases still read well

- **Given** eight places, a place name of 40 characters, a task of 500 characters, 200% browser zoom, or a screen 320 pixels wide
- **When** Ready, sorting or Settings opens
- **Then** nothing overlaps, the page never scrolls sideways (only Ready's columns may), and the place tiles wrap onto more rows
- **And** with "reduce motion" switched on in the device, nothing moves

### AC-011.9 Nothing else changes

- **Given** the browser and server tests from features 001 to 010
- **When** they run
- **Then** they pass, changed only where a test named something by its old look, such as the menu's "Unsorted (5)" text
- **And** the accessibility check finds no serious or critical problem on any screen, on a phone or a desktop, in light and in dark

### AC-011.10 Switching between light and dark

- **Given** any signed-in screen with the menu, on a phone or a desktop
- **When** I look for the switch
- **Then** a sliding switch with a sun and a moon sits beside the catch box on a phone, and at the foot of the menu column on a desktop. Its knob shows a sun in light mode and a moon in dark mode
- **And** until I first use it on this device, the app follows the device's own light or dark setting, and changes at once when the device changes
- **And** one tap, click, or Space or Enter switches every screen to the other mode at once, with no reload, and the knob slides across. From then on the app keeps that mode on this device after a reload, after closing the app, after signing out and in, and offline, and stops following the device. Other devices keep their own choice, and nothing is sent to the server
- **And** the switch is announced as "Dark mode", on or off, and its tap area is at least 44 by 44
- **And** sorting and a weekly reset step on a phone, which hide the menu and catch box, keep the mode without showing the switch
- **And** sign in, sign up and "Choose a new password" have no switch, and use the mode saved on that device, or the device's setting if none
- **And** no screen flashes the other mode while it loads, and the browser bar on a phone, and the Home Screen app's bar, match the mode in use
- **And** if the browser can't store the choice, as in some private windows, the switch still works until the tab closes, and nothing else breaks
- **And** with "reduce motion" switched on, the knob moves without sliding

### AC-011.11 The dark look

- **Given** Dark is in use, chosen or matched from the device
- **When** any screen opens
- **Then** the background is near-black `#121417`, text is `#E8EAED`, and the desktop menu and the catch box are a shade lighter
- **And** on Ready each place card is dark with a wash of its colour, and its name, count pill and tick boxes take its full colour. A ticked box fills with the place colour
- **And** when sorting, place tiles are dark with a wash of their colour. The chosen one fills with its full colour, with ink text, a white ring and a tick mark
- **And** yellow, coral and green still mark current, needs attention and complete, always with words
- **And** every criterion from AC-011.1 to AC-011.9 holds in dark too, including 4.5 to 1 for all text and a visible focus ring

### AC-011.12 The look is guarded by checks

- **Given** the one check command, `scripts/check.sh`, after this feature
- **When** it runs
- **Then** screenshot tests compare Ready, sorting, Unsorted, Settings and sign in, on a phone and a desktop, in light and dark, with fixed sample tasks, against pictures the owner approved, and fail on any change beyond a small tolerance
- **And** a new or changed picture is only accepted with the owner's approval, recorded in the feature's validation file
- **And** a check fails if any stylesheet outside the shared tokens uses a raw colour, corner size or font size
- **And** a test works out the contrast of text on every place colour, and on each background, in light and dark, and fails below 4.5 to 1

## Non-functional requirements

- **N-002 Access:** WCAG 2.2 AA. Ink on every place colour and on white is at least 4.5 to 1. Touch targets stay at least 44 by 44.
- **N-001 Speed:** the font adds at most 120 KB, in WOFF2 and Latin only, and the page doesn't jump when it arrives.
- **N-006 Browsers:** as now. The bottom bar respects the iPhone's safe area.

## Out of scope

- Keeping the light or dark choice on the account, so it follows me to other devices.
- A schedule, such as dark after sunset, or a way back to following the device once the switch has been used.
- An Appearance section in Settings.
- New words, new screens, a new Home Screen icon or a logo.
- Adding, removing or renaming menu items, and any change to what a screen does.
- Animations beyond the tick and hover or pressed states.

## Open questions

None.
