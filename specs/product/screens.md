# Screens

Look: C's layout with A's colours (D-026). Built pictures are in `design/screen-*.html`.

| Token | Value | Used for |
|---|---|---|
| Ink | `#1B2938` | Text, borders, main buttons |
| Paper | `#FFFFFF` | Background |
| Blue, green, yellow, coral, lilac | `#9ABBE0` `#93C6A5` `#F6D06F` `#F08F78` `#C2AFDA` | Computer, Calls, Errands, Home, Anywhere |
| Pink, aqua, sand | `#E3A6C4` `#A9D3D0` `#D4C69A` | Extra places |
| Type | Overpass 400, 700, 800, served by the app | Everything |

Outside Ready and the place buttons, yellow marks the current item, coral needs attention and green is complete, always with words as well.

| Screen | Contains | States | Phone | Desktop |
|---|---|---|---|---|
| Sign in, sign up | R-001 | Wrong details, paused, offline | One column | Same, centred |
| Choose a new password | R-001, opened by a reset link | Link no longer works | One column | Same, centred |
| Ready | R-006 | Empty, reset line, offline | Stacked bands, one open | Columns |
| Unsorted | List of loose ends and "Start sorting" | Empty, waiting to send | List | List |
| Sort | R-005 | Missing field, saving, failed, already sorted, all sorted | Card fills the screen, no menu, "File it" stays in reach at the bottom | Keeps the menu, card in two columns |
| Projects | R-007, stuck ones marked | Empty | List, then project page | List beside the project |
| Task | R-008 details | Not found | Full page | Panel on the right |
| More | Links to With others, Later, Coming back, Done, Trash, Weekly reset, Settings | Counts | List | Menu |
| With others, Later, Coming back, Done, Trash | R-008, R-009 | Empty | List | List |
| Weekly reset | R-010 | Resume, step clear, finished | Steps, then one at a time | Steps beside the current one |
| Settings | Places, time zone, reset day, resets finished, password, Home Screen help, shortcut list, sign out | Unsent thoughts | List | List |

Every failed save keeps what was typed, says it wasn't saved, and offers "Try again". Every list has a loading state that doesn't move the page when it fills.
