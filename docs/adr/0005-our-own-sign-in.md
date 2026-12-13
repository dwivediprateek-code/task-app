# 0005 Our own sign-in, from standard parts

- **Status:** Proposed
- **Date:** 2026-12-13
- **Decided by:** Recommended by the agent, waiting for the owner
- **Reversibility:** Costly

## Context

R-001 has specific rules: no email, a reset link made by a command, a 15-minute pause after 10 failed tries, and changing the password ends other sessions.

## Decision

Write a small sign-in ourselves. Passwords use scrypt from Node, with the strength setting stored beside each one so it can be raised later. Sessions are random tokens, kept in a cookie that scripts can't read and stored only as a hash.

## Alternatives rejected

- **A sign-in library.** More features and more eyes on it, but it brings its own tables and assumes email. We would bend it to fit most of R-001.
- **A sign-in company.** Costs money as the app grows, and sends emails outside, which the privacy section rules out.
- **Tailscale identity.** No password at all, but it ties accounts to this network and contradicts R-001.

## Consequences

Easier: it does exactly what the spec says, with no extra packages. Harder: mistakes are ours, so features 001 and 007 get an independent security review. Moving to a library later keeps the accounts, but needs a way to read our password format. Revisit when adding email, sign-in with Google or two-step sign-in.
