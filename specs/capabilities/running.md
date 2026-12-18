# Running the app

Covers: the live and preview copies, updates with backups, and the owner's commands
Last changed by: 008-everyday-running

How this part of the product behaves today. Read this, not old feature folders, to learn current behaviour. Feature folders keep the history; this file keeps the present.

## Rules

### Good neighbour

The app listens only on 127.0.0.1, sends no HSTS or Clear-Site-Data header, uses its own cookie name, and leaves other apps' Tailscale links unchanged. Changes are accepted only from this copy's own configured addresses, and the sign-in cookie always needs HTTPS.

From: AC-001.10

### Live and preview stay apart

The live copy has its own lasting HTTPS address and its own database, started empty; the preview keeps its own address. Signing in or out on one doesn't touch the other, and either can be stopped or broken without affecting the other.

From: AC-008.1, AC-008.2

### It stays up

After a crash, a database stop or a restart, live is back within a minute of the computer being ready, without anyone signing in, with every saved record intact. Health answers 200 only when the database answers, 503 with a reason otherwise.

From: AC-008.2

### A copy before each change, and going back

The update command stops live, copies the database, checks the copy by restoring it, and only then changes anything; no save can slip in between. If anything fails, the previous version and its data come back, or live stays stopped with the copy named. One update runs at a time; the last 10 checked copies are kept, never pruning the one needed to go back.

From: AC-008.3, AC-008.4

### Nothing tied to this computer

Addresses, ports, database, cookie name and install folder are all configuration; nothing is written into product code. A missing or wrong setting, or a taken port, stops the app with one plain sentence and never falls back to another copy.

From: AC-008.5

### One command each

Start, stop, update and logs are one command each from the live installation, do only that job, are safe to repeat, and fail with one plain sentence. Stopping keeps the database and its records. Updates are run by the owner or their agent, never automatically.

From: AC-008.6

### The owner's commands point at live

Reset-link and remove-account commands for a live email use the live database and print live addresses, whether live is running or not, and refuse bad input in one sentence with no stack trace or secret.

From: AC-008.7
