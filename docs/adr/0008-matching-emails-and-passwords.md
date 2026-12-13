# 0008 How emails and passwords are matched

- **Status:** Accepted
- **Date:** 2026-12-13
- **Decided by:** Owner accepted the recommendation (D-053, D-057)
- **Reversibility:** Costly

## Context

The same letter can be stored as different computer codes, depending on the keyboard. Without a fixed rule, the right password could fail on another device, or one person could end up with two accounts. Only a scrambled form of the password is kept, so a later change of rule can't be applied to it.

## Decision

- **Email:** remove surrounding spaces, convert to Unicode NFKC, then to ordinary lower case. The server does this in one place and stores the result beside the email as typed.
- **Password:** convert to Unicode NFKC, then hash. Capitals and spaces count.

## Alternatives rejected

- **Use both exactly as typed.** Simplest, but the same password can fail on another keyboard.
- **NFC, a milder conversion.** Keeps more differences, including wide letters from Japanese keyboards, so a password typed there could fail elsewhere.
- **Case folding for emails.** Treats "ß" and "ss" as the same, so two different addresses could collide.

## Consequences

Easier: one password works from every device. Harder: every place that handles either must use the shared rule, including the reset command in feature 007. Changing the email rule means rewriting every account and checking for collisions. Changing the password rule means resetting the passwords it affects. Revisit only if we move to another sign-in system.
