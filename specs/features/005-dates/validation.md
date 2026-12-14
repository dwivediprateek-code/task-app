# 005 Dates: validation

Validated on:
Commit:

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-005.1 Due in Ready | | |
| AC-005.2 Dates while sorting | | |
| AC-005.3 Bring back on, for a Ready task | | |
| AC-005.4 Bring back on, for a Later task | | |
| AC-005.5 Coming back | | |
| AC-005.6 Set, change and remove dates | | |
| AC-005.7 Dates that clash | | |
| AC-005.8 Moving a dated task | | |
| AC-005.9 Dates and projects | | |
| AC-005.10 A project in Later | | |
| AC-005.11 Midnight, clock changes and travel | | |
| AC-005.12 Two devices, trouble and privacy | | |
| Logs hold no dates | | |
| Ready with 2,000 dated tasks, beside 2,000 without | | |
| Accessibility checks | | |

Output of `bash scripts/check.sh`:

## Device checks

Every criterion a person can see gets a row for each device on the Devices line.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-005.1 Due in Ready | Phone, touch | | | |
| AC-005.1 Due in Ready | Desktop, keyboard and mouse | | | |
| AC-005.2 Dates while sorting | Phone, touch | | | |
| AC-005.2 Dates while sorting | Desktop, keyboard and mouse | | | |
| AC-005.3 Bring back on, for a Ready task | Phone, touch | | | |
| AC-005.3 Bring back on, for a Ready task | Desktop, keyboard and mouse | | | |
| AC-005.4 Bring back on, for a Later task | Phone, touch | | | |
| AC-005.4 Bring back on, for a Later task | Desktop, keyboard and mouse | | | |
| AC-005.5 Coming back | Phone, touch | | | |
| AC-005.5 Coming back | Desktop, keyboard and mouse | | | |
| AC-005.6 Set, change and remove dates | Phone, touch | | | |
| AC-005.6 Set, change and remove dates | Desktop, keyboard and mouse | | | |
| AC-005.7 Dates that clash | Phone, touch | | | |
| AC-005.7 Dates that clash | Desktop, keyboard and mouse | | | |
| AC-005.8 Moving a dated task | Phone, touch | | | |
| AC-005.8 Moving a dated task | Desktop, keyboard and mouse | | | |
| AC-005.9 Dates and projects | Phone, touch | | | |
| AC-005.9 Dates and projects | Desktop, keyboard and mouse | | | |
| AC-005.10 A project in Later | Phone, touch | | | |
| AC-005.10 A project in Later | Desktop, keyboard and mouse | | | |
| AC-005.11 Midnight, clock changes and travel | Phone, touch | | | |
| AC-005.11 Midnight, clock changes and travel | Desktop, keyboard and mouse | | | |
| AC-005.12 Two devices, trouble and privacy | Phone, touch | | | |
| AC-005.12 Two devices, trouble and privacy | Desktop, keyboard and mouse | | | |

## Still works

Earlier features checked again after this change.

## Independent review

Model used, findings, and what was done about each. Look hardest at AC-005.4, the one change the app makes by itself (D-077).

## For the owner to try

The preview link, then at most five steps. Say which are for the phone and which for the desktop, and what they should see.

## Not verified
