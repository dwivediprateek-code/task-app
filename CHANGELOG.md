# Changelog

What changed for the person using the app, newest first.

## Unreleased

## 1.0.0 — 2026-12-17

### Small finishing touches

- More no longer jumps up a line when its counts arrive.
- The menu keeps More highlighted on the screens you reach from it, such as Later, Done and Trash.
- The day something was handed over reads "1 Dec", like every other date in the app.
- Counts and dates keep their width as the numbers change, and an overdue tag that needs two lines breaks before the date.
- If the first step of a weekly reset can't be saved on a phone, its message keeps the same margins as the rest of the screen.
- On every step of the weekly reset, Stop sits beside the step's heading.
- On a phone, the buttons at the bottom of sorting line up with the fields above them.
- Dropdowns look like the other fields, on iPhone as well.
- The list of keyboard shortcuts lines up, and the dash in "1–8" no longer looks like a key.

### New look, light and dark

- Every screen has a new look: one font, white and ink, your places as full-colour cards and tiles, and round tick boxes.
- The menu is a column on the left on a desktop and a bar at the bottom of the screen on a phone, with Unsorted's count beside it.
- Dark mode, with a sun and moon switch beside the catch box on a phone and at the foot of the menu on a desktop. Until you first use it, the app follows your device. After that it keeps your choice on that device, including offline and after signing out.
- Rows that open something can be tapped or clicked across their whole width, and Settings groups each section in a card.
- With "reduce motion" on in your device, nothing slides.

### Offline catching and Home Screen

- Catch a thought with no connection: it is written to the device first, shows "Waiting to send" at once, and sends in order once the app answers again. Closing the app, tab or phone doesn't lose it.
- Read Ready, Unsorted, the lists, Projects, a task and a project offline from their last loaded copies, with an "Offline. As of ..." line in the account's time zone. Sorting and the weekly reset wait for a connection, and offline fields and controls stay reachable but say they can't change anything yet.
- A thought the app refuses shows "Not saved" with Try again and Remove; Remove asks first and works offline. If this browser can't keep thoughts, a line says so and the app keeps them in memory.
- Signing out, an ended session, another account signing in or up, a new-password link for another account, and a saved copy over 30 days old remove what was kept on the device as the spec says.
- Add the app to the Home Screen on iPhone or Android using the steps in Settings, with its own icons, name and no browser bars.
- The app keeps one whole version of its files at a time. A clean tab switches to a new version when it comes back to the front; a tab with typed words or unsaved work shows "A new version is ready" with Reload, and waiting thoughts survive the switch.

### Places and settings

- Manage your places in Settings: see them in your order with each colour named in words, add up to 8 places (starting with the first unused colour), rename any place other than Anywhere, and pick from the 8 colours — choosing another place's colour swaps the two and says so.
- Reorder places with "Move up" and "Move down" (keeping keyboard focus) or by dragging the handle with a mouse or finger; Escape or dropping outside puts it back. Ready, place buttons and the 1 to 8 sort shortcuts follow the new order.
- Delete any place other than Anywhere: Settings counts how many tasks will move to Anywhere (including Done, Later and Trash) and asks first; "Keep it" or Escape returns focus. Anywhere says it can't be renamed or deleted, and can still be moved and recoloured.
- Change your time zone in Settings, seeing today's date in that zone and a one-tap button when this device is in a different zone. Due, bring-back and handed-over dates stay the same plain days, while "today" and what comes back follow the new zone.
- Change your weekly reset day in Settings. Changes start on the next chosen weekday (never today), stretching or shortening the current week while keeping past weeks' dates and "Resets finished" honest. Replacing or cancelling before it starts works cleanly.

### Everyday running

- There is now a live app for real use at `https://prateek-ubuntu.tailbfa444.ts.net:10444`, starting empty and separate from the preview. It starts with the computer and comes back by itself after a crash or restart.
- `/home/prateekdwivedi/taskapp-live/livectl` has one command each to start, stop, read logs or update the live copy. Updates build and check a clean `main` release, copy and verify the live database first, then switch; any failure restores the previous version and data. The last 10 owner-only copies are kept.
- `livectl password-link -- email` and `livectl remove-account -- email` work on live accounts and print the live address.
- The preview stays separate at `https://prateek-ubuntu.tailbfa444.ts.net:10443`; anything in it stays pretend.

### Account safety

- Change your password in Settings, under the email. Your other devices are signed out, and this browser stays signed in.
- After 10 wrong passwords for one email, sign-in pauses for 15 minutes and says how long is left. Wrong current passwords in Settings pause too, counted separately. A right password starts the count again.
- Forgot your password? The sign-in page always says to ask whoever runs this app. They can run `npm run password-link -- name@example.com` to make a one-time link for a phone or desktop. It works for one hour, opening or previewing it doesn't use it up, and setting a new password ends every earlier session and any pause. Only the newest link works, and changing the password in Settings cancels it.
- Someone with access to the computer can remove an account with `npm run remove-account -- name@example.com`. It names the account, says everything in it goes for good, and asks for the email before removing; anything else removes nothing. The email can sign up again, starting empty.
- Reset links and passwords never appear in logs or the address bar, and failed tries are stored without a readable email and deleted within a day.

### Weekly reset

- A new Weekly reset on More leads through five short steps: sort loose ends, look at last week and next week, give every stuck project a next step, chase what's with others, and look through Later. Stop at any point and carry on within 7 days, on any device.
- Start only begins a reset when you press Start. Each step clears itself when there is nothing left, and you can skip any step; a skipped step keeps the reset from counting until you do it with "Do them now". Finishing counts once for the reset week it ends in, in the account's time zone, and says which week that was and when the next reset day is.
- Steps 1 to 5 use the same card, project form, place picker and messages as the rest of the app. Undo, dates, projects and the keys work as they do in sorting. Hand a stuck project's step to someone with "Someone else", or move the project to Later or finish it.
- Steps 4 and 5 ask one item at a time and show how many are left. Keeping something or putting it in Later counts as looking at it today, so the next reset asks about different things; at most 10 Later things are asked about in one reset. Taking a task back or making one ready asks for a place when it has none, and deleting a Later project asks about its tasks.
- When an answer leaves an active project stuck, the reset asks "What's next for (project)?" before the next item, with "Project finished" and "Not now". "Not now" never stops the reset counting.
- A line on Ready, above the places, says "Time for your weekly reset" or "Carry on with your weekly reset" until that week counts or you choose "Not this week". It first appears on the first reset day after you signed up.
- Settings shows "Resets finished: 4 of the last 6 weeks", counted from the week you first sorted a loose end. It stays even if that first task is later deleted.
- W opens the weekly reset on a desktop.

### Dates

- Give a task a due date, and it says so in Ready: "overdue since 4 Dec", "due today", "due tomorrow", "due Friday" or "due 12 Jan". Overdue is bold red and always says "overdue".
- Ready is in due order: overdue first, then due today, then later days, then tasks without a date.
- Add a date while sorting, or on a task's page. A real day between 2000 and 2099 is taken, and a half-typed day is refused rather than saved as no day. Remove either date whenever you like.
- Give a Ready or Later task a day to come back. Until that day it stays out of Ready and its counts, and waits in a new Coming back list on More. On the day it returns to Ready, or to Unsorted if it was kept for later; when that happens the first line of its note says what it lost, such as "Was due 20 Jan 2027, in project Garden fence".
- A day to come back must be after today, and not after a due date that is today or ahead. Moving a due date before it says so, then takes the later day away. Making a task ready or handing it to someone does the same.
- Tasks in Later show the day they come back, and Done and Trash never call a task overdue. Restoring from Trash brings both dates back and says where the task went.
- A project whose only open task is waiting for a day says "1 coming back" instead of "Stuck", and Ready doesn't ask "What's next?". Making a Later project active says how many tasks went back to Unsorted.
- The day is the account's, not the device's, so a phone set to another country still shows the right day. A list left open over midnight moves to the new day within a minute and keeps anything half typed.
- "File it", "Keep for later" and "Already done" save the card's dates. Undo reopens the card with them, and a message says when someone else will have the task instead.

### Projects

- Projects live on their own screen, stuck ones first, each with one line saying "Stuck: no next step", "2 ready" or "1 with others". Add one with a name, and a "Done when" if you want it.
- A project's page holds its steps. Each one is a Ready task in the project, added one after another, and ticking it works exactly as it does in Ready.
- Give a task a project from its page, or choose None. Ready shows the project's name under the words.
- On the Sort card, choose a project or make one: a new project starts with the card's words as its name, and Undo removes a project the card made.
- When the last step of a project is ticked and its Undo goes, Ready asks "What's next for (project)?" and offers a box, the places, "Project finished" and "Not now". It never takes focus or covers what you are typing.
- With nothing ready, Ready lists your projects and leads to the one that needs a step. Loose ends still come first.
- Move a project to Later to hide its work until you make it active again. Finish it to keep it in Done for 90 days, where Reopen brings it back. Delete it and its tasks go with it, and Trash keeps both for 30 days.
- Finishing or deleting a project asks what to do with its open tasks first. The same "changed elsewhere" and "not saved" answers you get elsewhere come with it.
- G then P opens Projects on a desktop.

### Other lists

- Hand a task to someone by choosing "Someone else" and adding their name. It moves to With others with the day it was handed over.
- Keep a task for later, mark it done or delete it from the Sort card, behind one "More actions" control. Undo covers all four card actions.
- With others, Later, Done and Trash are on a new More page with counts. The lists show their tasks in the right order and let you act on each one.
- Open any task to change its words, note, place or state, on a phone page or a desktop panel. Notes stay plain text, and web addresses open safely.
- Reopen a done task, restore one from Trash, or move it between lists. A trashed task with no place goes to Anywhere and says so.
- Trash empties itself after 30 days, and Done shows the last 90 days.
- G then L opens Later on a desktop.

### Sorting into Ready

- Loose ends are sorted one at a time, oldest first. A card starts with the original words, and nothing is chosen as its place.
- Choose a place and press File it. The first step and place are checked beside each field, and the card keeps everything when a save fails.
- Changed words keep the original words at the start of the note. If that would be too long, the card offers the original words back.
- Skip keeps a loose end for next time, Stop leaves sorting, and both ask first if the card was changed. Back, menu links and closing the page ask too.
- Undo after filing puts the loose end back exactly as it was and reopens the card with the first step and place you filled in.
- Sorting ends with All sorted and a link to Ready, or with the number skipped. A thought added meanwhile joins the end.
- A lost connection, a task sorted elsewhere, and an ended session keep the card safe and say what happened.

### Ready

- Ready is the first screen after signing in. On a desktop, each place with tasks is a column in your order, and the columns scroll sideways. On a phone, places are stacked bands with counts and one open at a time.
- Tick a task and it is saved at once, stays struck through for 5 seconds, and can be undone. Each tick has its own five seconds, and they wait while Undo has focus or the pointer.
- With nothing ready, Ready offers sorting when there are loose ends, or the catching box when there are none.
- Sorting, Ready and the card work from the menu, with S, G then R and G then U, the numbers 1 to 8 for a place, and Ctrl or Cmd with Enter to file.
- On a phone, the card fills the screen and File it stays above the keyboard.

### Catching thoughts

- Create an account with an email and a password, and stay signed in for 30 days.
- Type a thought and press Enter, or tap Add. The box clears and keeps focus, so several can be caught in a row.
- Pasted or long text keeps its first line as the thought and puts the rest in a note behind "Note".
- A thought that doesn't save stays beside the box marked "Not saved", with Try again. Nothing is lost or doubled.
- Another device signed in to the same account shows a new thought when it is returned to, or within a minute.
- Settings shows the account's email, the keyboard shortcuts with their switch, and Sign out. Signing out asks first when thoughts are waiting.
- On a desktop, N catches a thought, G then U opens Unsorted, and ? lists the shortcuts. The switch turns them off on that device.
