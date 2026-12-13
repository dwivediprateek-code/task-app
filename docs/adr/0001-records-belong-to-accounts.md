# 0001 Every record belongs to an account

- **Status:** Accepted
- **Date:** 2026-12-13
- **Decided by:** Owner (D-018)
- **Reversibility:** One-way door

## Context

The app has one person at first, but may be sold. Adding accounts once people's data is mixed together risks showing one person's tasks to another.

## Decision

Every record carries its account from the first day. People sign in with email and password.

## Alternatives rejected

- **One person, no accounts.** Less work in every feature, but a risky rebuild if the app is ever sold.

## Consequences

Easier: opening the app to more people later. Harder: every table, route and test has to deal with accounts. Revisit: never, in practice.
