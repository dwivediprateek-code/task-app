# Screens

Look: Studio with Poster colours, in light and dark (D-120 and D-123, replacing D-026). The picture is [design/new-look.html](design/new-look.html), sections "B+A" and "Dark mode". A sliding sun and moon switch, beside the catch box on a phone and at the foot of the menu column on a desktop, chooses light or dark on each device. Until it is first used, the device's own setting decides. The older pictures in `design/screen-*.html` still show what each screen contains, but not its look.

| Token | Value | Used for |
|---|---|---|
| Ink | `#1B2938` | Text, borders, main buttons, focus ring, ticked boxes |
| Paper | `#FFFFFF` | Background, quiet buttons, count pills |
| Wash | `#F4F5F7` | The catch box, the desktop menu, quiet surfaces |
| Line | `#E4E6EA` | Dividers on white |
| Blue, green, yellow, coral, lilac | `#9ABBE0` `#93C6A5` `#F6D06F` `#F08F78` `#C2AFDA` | Computer, Calls, Errands, Home, Anywhere, in full strength on cards and tiles |
| Pink, aqua, sand | `#E3A6C4` `#A9D3D0` `#D4C69A` | Extra places |
| Type | Plus Jakarta Sans 400, 600, 700, 800, served by the app | Everything |
| Corners | 10 px controls, 16 px cards | |
| Dark: background, raised, text | `#121417` `#1A1D21` `#E8EAED` | Dark mode. Place cards and tiles are dark with a wash of the place colour; names, counts and tick boxes take the full colour |
| Spacing | 4, 8, 12, 16, 24, 32 px | |

Outside Ready and the place tiles, yellow marks the current item, coral needs attention and green is complete, always with words as well. Text on a place colour is always ink, never grey.

Menu: a column on the left at 720 pixels and wider, a bar at the bottom of the screen below that. The catch box is at the top of the content. Rows that open something are whole-width targets, never underlined links. Tick boxes are round.

| Screen | Contains | States | Phone | Desktop |
|---|---|---|---|---|
| Sign in, sign up | R-001 | Wrong details, paused, offline | One column | Same, centred |
| Choose a new password | R-001, opened by a reset link | Link no longer works | One column | Same, centred |
| Ready | R-006 | Empty, reset line, offline | Stacked bands, one open | Columns |
| Unsorted | List of loose ends and "Start sorting" | Empty, waiting to send | List | List |
| Sort | R-005 | Missing field, saving, failed, already sorted, all sorted | Card fills the screen, no menu, "File it" stays in reach at the bottom | Keeps the menu, card in one column with its buttons underneath |
| Projects | R-007, stuck ones marked | Empty | List, then project page | List beside the project |
| Task | R-008 details | Not found | Full page | Panel on the right |
| More | Links to With others, Later, Coming back, Done, Trash, Weekly reset, Settings | Counts | List | Menu |
| With others, Later, Coming back, Done, Trash | R-008, R-009 | Empty | List | List |
| Weekly reset | R-010 | Resume, step clear, finished | Steps, then one at a time | Steps beside the current one |
| Settings | Places, time zone, reset day, resets finished, password, Home Screen help, shortcut list, sign out | Unsent thoughts | List | List |

Every failed save keeps what was typed, says it wasn't saved, and offers "Try again". Every list has a loading state that doesn't move the page when it fills.
