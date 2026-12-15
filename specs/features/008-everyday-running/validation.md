# 008 Everyday running: validation

Validated on:
Commit:

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-008.1 One lasting address | | |
| AC-008.2 It stays up | | |
| AC-008.3 A copy before each change | | |
| AC-008.4 Going back | | |
| AC-008.5 Nothing tied to this computer | | |
| AC-008.6 One command each | | |
| AC-008.7 The owner's commands point at live | | |
| Logs and files hold no secret, task word, note or email | | |
| The existing screens and data still work | | |

Output of `bash scripts/check.sh`:

## Device checks

Every criterion a person can see gets a row for each device on the Devices line.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-008.1 One lasting address | Phone, touch | Open the live link on the private network | | |
| AC-008.1 One lasting address | Desktop, keyboard and mouse | Open the live link on the private network | | |
| AC-008.2 It stays up | Phone, touch | Use the live app after a restart | | |
| AC-008.2 It stays up | Desktop, keyboard and mouse | Use the live app after a database stop | | |
| AC-008.3 A copy before each change | This computer, command | Run update with a database change | | |
| AC-008.4 Going back | This computer, command | Run update with a forced failure | | |
| AC-008.5 Nothing tied to this computer | This computer, command | Start a test copy with other settings | | |
| AC-008.6 One command each | This computer, command | Start, stop and read logs | | |
| AC-008.7 The owner's commands point at live | This computer, command | Make a reset link and remove a throwaway live account | | |

## Still works

Earlier features checked again after this change.

## Independent review

Model used, findings, and what was done about each.

## For the owner to try

The live link, then at most five steps. Say which are for the phone and which are for the desktop, and what they should see.

## Not verified
