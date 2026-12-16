# 010 Offline and Home Screen: validation

Validated on:
Commit:

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-010.1 Catch offline | | |
| AC-010.2 Send once, in order | | |
| AC-010.3 Waiting and refused thoughts are visible | | |
| AC-010.4 Signing out | | |
| AC-010.5 Session ended, or another account | | |
| AC-010.6 Read offline | | |
| AC-010.7 Saved copies stay private | | |
| AC-010.8 The device can't keep data | | |
| AC-010.9 Home Screen | | |
| AC-010.10 Updates | | |

Output of `bash scripts/check.sh`:

## Device checks

Every criterion a person can see gets a row for each device on the Devices line.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-010.1 | Phone, touch | | | |
| AC-010.1 | Desktop, keyboard and mouse | | | |
| AC-010.2 | Phone, touch | | | |
| AC-010.2 | Desktop, keyboard and mouse | | | |
| AC-010.3 | Phone, touch | | | |
| AC-010.3 | Desktop, keyboard and mouse | | | |
| AC-010.4 | Phone, touch | | | |
| AC-010.4 | Desktop, keyboard and mouse | | | |
| AC-010.5 | Phone, touch | | | |
| AC-010.5 | Desktop, keyboard and mouse | | | |
| AC-010.6 | Phone, touch | | | |
| AC-010.6 | Desktop, keyboard and mouse | | | |
| AC-010.7 | Phone, touch | | | |
| AC-010.7 | Desktop, keyboard and mouse | | | |
| AC-010.8 | Phone, touch | | | |
| AC-010.8 | Desktop, keyboard and mouse | | | |
| AC-010.9 | Phone, touch | | | |
| AC-010.9 | Desktop, keyboard and mouse | | | |
| AC-010.10 | Phone, touch | | | |
| AC-010.10 | Desktop, keyboard and mouse | | | |
| AC-010.9 | Owner's iPhone, Safari, then the Home Screen icon | Add to Home Screen, open with flight mode on, catch, reconnect | | |
| AC-010.9 | Android phone, Chrome, then the icon | Same steps | | |

## Still works

Earlier features checked again after this change, especially 001 (catching, sign-in, two accounts) and every browser test with the service worker blocked.

## Independent review

Model used, findings, and what was done about each.

## For the owner to try

The preview link, then at most five steps. Say which are for the phone and which for the desktop, and what they should see.

## Not verified
