# 0002 Accounts are private, with no sharing

- **Status:** Accepted
- **Date:** 2026-12-13
- **Decided by:** Owner (D-027)
- **Reversibility:** One-way door

## Context

Some similar products let people share projects. The first version is a personal system.

## Decision

Each record has exactly one account. "With others" holds a name as plain text, not a link to another account.

## Alternatives rejected

- **Shared projects or teams.** Needs invitations, permissions and rules for conflicting edits on every screen.

## Consequences

Easier: the privacy rule is one sentence, and the database can enforce it. Harder: adding sharing later touches data, permissions and every screen, which is weeks to months. Revisit if people ask for sharing more than anything else.
