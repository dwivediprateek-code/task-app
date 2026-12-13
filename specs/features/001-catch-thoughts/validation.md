# 001 Catch thoughts: validation

Validated on:
Commit:

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-001.1 Create an account | | |
| AC-001.2 Sign in and out | | |
| AC-001.3 Stay signed in | | |
| AC-001.4 Nobody sees anyone else's thoughts | | |
| AC-001.5 Catch a thought | | |
| AC-001.6 Long and pasted text | | |
| AC-001.7 Nothing is lost or doubled | | |
| AC-001.8 See it on the other device | | |
| AC-001.9 Both devices are complete | | |
| AC-001.10 Good neighbour | | |
| AC-001.11 Signed out with something unsaved | | |
| AC-001.12 Two accounts in one browser | | |
| Logs hold nothing private | | |
| Accessibility checks | | |

Output of `bash scripts/check.sh`:

## Device checks

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-001.1 Create an account | Phone, touch | | | |
| AC-001.1 Create an account | Desktop, keyboard and mouse | | | |
| AC-001.2 Sign in and out | Phone, touch | | | |
| AC-001.2 Sign in and out | Desktop, keyboard and mouse | | | |
| AC-001.3 Stay signed in | Phone, touch | | | |
| AC-001.3 Stay signed in | Desktop, keyboard and mouse | | | |
| AC-001.5 Catch a thought | Phone, touch | | | |
| AC-001.5 Catch a thought | Desktop, keyboard and mouse | | | |
| AC-001.6 Long and pasted text | Phone, touch | | | |
| AC-001.6 Long and pasted text | Desktop, keyboard and mouse | | | |
| AC-001.7 Nothing is lost or doubled | Phone, touch | | | |
| AC-001.7 Nothing is lost or doubled | Desktop, keyboard and mouse | | | |
| AC-001.8 See it on the other device | Phone, touch | | | |
| AC-001.8 See it on the other device | Desktop, keyboard and mouse | | | |
| AC-001.9 Both devices are complete | Phone, touch | | | |
| AC-001.9 Both devices are complete | Desktop, keyboard and mouse | | | |
| AC-001.10 Good neighbour | Phone, touch | | | |
| AC-001.10 Good neighbour | Desktop, keyboard and mouse | | | |
| AC-001.11 Signed out with something unsaved | Phone, touch | | | |
| AC-001.11 Signed out with something unsaved | Desktop, keyboard and mouse | | | |
| AC-001.12 Two accounts in one browser | Phone, touch | | | |
| AC-001.12 Two accounts in one browser | Desktop, keyboard and mouse | | | |

AC-001.4 has nothing to see on screen, so server tests cover it.

## Only a person or this computer can check

| Check | Evidence | Result |
|---|---|---|
| Links in `bash scripts/preview-link.sh list` are the same before and after | | |
| Unsorted with 2,000 thoughts shows within 1 second on the owner's phone | | |
| Real iPhone: the keyboard hides nothing, and the password manager works | | |

## Still works

Nothing came before this feature except the health check.

## Independent review

Covers sign-in and account separation. Model used, findings, and what was done about each.

## For the owner to try

## Not verified
