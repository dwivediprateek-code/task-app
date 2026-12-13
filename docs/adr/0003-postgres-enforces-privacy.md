# 0003 PostgreSQL enforces the privacy rule

- **Status:** Proposed
- **Date:** 2026-12-13
- **Decided by:** Recommended by the agent, waiting for the owner
- **Reversibility:** Costly

## Context

R-002 says the database must keep accounts apart as well as the code. In plain terms: if we forget a filter in the code, the database should still refuse.

## Decision

Use PostgreSQL 18 with row-level security, separate roles for sign-in and product data, and links that include the account. The details are in [architecture](../../specs/architecture.md#how-accounts-are-kept-apart-r-002).

## Alternatives rejected

- **SQLite.** One file and nothing to run, but it has no per-account rules, so it can't meet R-002.
- **One database file per account.** Strong separation, but every database change runs once per account, and sign-in needs a shared one anyway.
- **Hosted PostgreSQL.** Costs money or has limits, and tasks would leave this computer.

## Consequences

Easier: moving to a hosted server, since nearly all offer PostgreSQL. Harder: one more thing has to be running on this computer. Changing database later means rewriting the privacy layer: a week or more, plus moving the data.
