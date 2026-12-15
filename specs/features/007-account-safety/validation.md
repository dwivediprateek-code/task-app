# 007 Account safety: validation

Validated on:
Commit:

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-007.1 Change the password | | |
| AC-007.2 A password change that doesn't work | | |
| AC-007.3 Pause after failed tries | | |
| AC-007.4 Make a reset link | | |
| AC-007.5 Use a reset link | | |
| AC-007.6 A link that no longer works | | |
| AC-007.7 Help on the sign-in page | | |
| AC-007.8 Remove an account | | |
| Logs and stored data hold no password, link secret or readable email | | |
| The database change only adds, and existing sessions keep working | | |
| Accessibility checks | | |

Output of `bash scripts/check.sh`:

## Device checks

Every criterion a person can see gets a row for each device on the Devices line.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-007.1 Change the password | Phone, touch | | | |
| AC-007.1 Change the password | Desktop, keyboard and mouse | | | |
| AC-007.2 A password change that doesn't work | Phone, touch | | | |
| AC-007.2 A password change that doesn't work | Desktop, keyboard and mouse | | | |
| AC-007.3 Pause after failed tries | Phone, touch | | | |
| AC-007.3 Pause after failed tries | Desktop, keyboard and mouse | | | |
| AC-007.4 Make a reset link | This computer, command | | | |
| AC-007.4 Make a reset link | The link opened on a phone, touch | | | |
| AC-007.4 Make a reset link | The link opened on a desktop, keyboard and mouse | | | |
| AC-007.5 Use a reset link | Phone, touch | | | |
| AC-007.5 Use a reset link | Desktop, keyboard and mouse | | | |
| AC-007.6 A link that no longer works | Phone, touch | | | |
| AC-007.6 A link that no longer works | Desktop, keyboard and mouse | | | |
| AC-007.7 Help on the sign-in page | Phone, touch | | | |
| AC-007.7 Help on the sign-in page | Desktop, keyboard and mouse | | | |
| AC-007.8 Remove an account | This computer, command | | | |
| AC-007.8 Remove an account | Phone, touch | | | |
| AC-007.8 Remove an account | Desktop, keyboard and mouse | | | |
| Password managers fill and save | Phone, touch | | | |
| Password managers fill and save | Desktop, keyboard and mouse | | | |

## Still works

Earlier features checked again after this change.

## Independent review

Models used, findings, and what was done about each. This feature needs both reviewers in [models](../../../docs/sdd/models.md).

## For the owner to try

The preview link, then at most five steps. Say which are for the phone and which for the desktop, and what they should see.

## Not verified
