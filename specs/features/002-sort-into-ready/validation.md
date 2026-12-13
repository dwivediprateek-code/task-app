# 002 Sort into Ready: validation

Validated on:
Commit:

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-002.1 The quickest path | | |
| AC-002.2 Something is missing or too long | | |
| AC-002.3 The original words are kept | | |
| AC-002.4 Skip, stop and finish | | |
| AC-002.5 Undo a filed card | | |
| AC-002.6 Trouble while sorting | | |
| AC-002.7 Ready on a desktop | | |
| AC-002.8 Ready on a phone | | |
| AC-002.9 Tick and undo | | |
| AC-002.10 Nothing ready, a lot ready, or no connection | | |
| AC-002.11 Ready comes first | | |
| AC-002.12 Nobody reaches anyone else's tasks or places | | |
| AC-002.13 Keyboard shortcuts | | |
| Logs hold nothing private | | |
| Accessibility checks | | |

Output of `bash scripts/check.sh`:

## Device checks

AC-002.12 has no row, because nobody sees it. AC-002.7 and AC-002.13 are desktop only, and AC-002.8 is phone only.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-002.1 The quickest path | Phone, touch | | | |
| AC-002.1 The quickest path | Desktop, keyboard and mouse | | | |
| AC-002.2 Something is missing or too long | Phone, touch | | | |
| AC-002.2 Something is missing or too long | Desktop, keyboard and mouse | | | |
| AC-002.3 The original words are kept | Phone, touch | | | |
| AC-002.3 The original words are kept | Desktop, keyboard and mouse | | | |
| AC-002.4 Skip, stop and finish | Phone, touch | | | |
| AC-002.4 Skip, stop and finish | Desktop, keyboard and mouse | | | |
| AC-002.5 Undo a filed card | Phone, touch | | | |
| AC-002.5 Undo a filed card | Desktop, keyboard and mouse | | | |
| AC-002.6 Trouble while sorting | Phone, touch | | | |
| AC-002.6 Trouble while sorting | Desktop, keyboard and mouse | | | |
| AC-002.7 Ready on a desktop | Desktop, keyboard and mouse | | | |
| AC-002.8 Ready on a phone | Phone, touch | | | |
| AC-002.9 Tick and undo | Phone, touch | | | |
| AC-002.9 Tick and undo | Desktop, keyboard and mouse | | | |
| AC-002.10 Nothing ready, a lot ready, or no connection | Phone, touch | | | |
| AC-002.10 Nothing ready, a lot ready, or no connection | Desktop, keyboard and mouse | | | |
| AC-002.11 Ready comes first | Phone, touch | | | |
| AC-002.11 Ready comes first | Desktop, keyboard and mouse | | | |
| AC-002.13 Keyboard shortcuts | Desktop, keyboard and mouse | | | |

## Still works

Signing up, in and out, catching, "Not saved", two accounts in one browser, and the other device from 001.

## Independent review

## For the owner to try

## Not verified
