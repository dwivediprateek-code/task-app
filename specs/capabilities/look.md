# Look, layout and input

Covers: the shared visual design, menus, light and dark, touch and keyboard, and the checks that guard them
Last changed by: 011-new-look

How this part of the product behaves today. Read this, not old feature folders, to learn current behaviour. Feature folders keep the history; this file keeps the present.

## Rules

### One look on every screen

All text is Plus Jakarta Sans served by the app, ink on white in light mode, with no request to any other website, offline included. Sign in, sign up and "Choose a new password" share the same font and buttons.

From: AC-011.1

### Menu on a desktop

A left column holds Ready, Unsorted (with a count pill), Projects and More, each an icon and word; the current one is raised, bold and announced. The catch box runs across the top of the content with its status lines beneath. Tab goes menu, catch box, screen.

From: AC-011.2

### Menu on a phone

A bottom bar holds the same four items, each at least 44 by 44 pixels and clear of the home bar, with the catch box at the top. The bar never covers the box being typed in or the main button. Sorting and reset steps hide both.

From: AC-011.3

### Rows, links and buttons

Only links inside sentences are underlined, never browser blue. A row that opens something is one full-width target at least 44 pixels tall. Buttons are main (filled ink) or quiet (outlined), and disabled ones look it. Every control has a visible 3 pixel focus ring.

From: AC-011.6

### Every screen shares the parts

Every other screen uses the same type sizes, cards, rows, fields and buttons; Settings groups sections in cards. On a desktop the project page and task panel sit beside their list. States that need attention use coral and words.

From: AC-011.5, AC-011.7

### Hard cases and motion

Nothing overlaps and only Ready's columns scroll sideways; place tiles wrap. With reduce motion on, nothing moves.

From: AC-011.8

### Light and dark

A sun and moon switch sits beside the catch box on a phone and at the foot of the menu on a desktop, announced as "Dark mode". Until first used it follows the device; afterwards one action switches every screen at once and the device remembers it (for the tab only if storage is blocked). No screen flashes the other mode, and the browser and Home Screen bars match. Dark mode is near-black with lighter menu and catch box, place cards washed in their colour, and every light-mode rule holds, 4.5 to 1 contrast included.

From: AC-011.10, AC-011.11

### Phone and desktop, touch and keyboard

Everything works by touch only, keyboard only, or mouse apart from typing, and nothing hides behind the phone keyboard. Desktop shortcuts (N, G then U, G then R, S, ?) do nothing while typing, the shortcut list shows only working ones, and all can be switched off per device.

From: AC-001.9, AC-002.13

### Guarded by checks

Existing tests still pass, and the accessibility check finds no serious or critical problem on any screen, phone or desktop, light or dark. Screenshot tests compare the main screens against owner-approved pictures, and new pictures need recorded approval. A check fails any raw colour, radius or font size outside the shared tokens, and a test fails any text below 4.5 to 1 on every place colour and background.

From: AC-011.9, AC-011.12
