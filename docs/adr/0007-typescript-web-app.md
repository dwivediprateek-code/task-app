# 0007 One TypeScript web app and one server

- **Status:** Proposed
- **Date:** 2026-12-13
- **Decided by:** Recommended by the agent, waiting for the owner. Web instead of native is D-010
- **Reversibility:** Costly

## Context

Phone and desktop must do everything (R-011), catching must work offline, and AI agents will write most of the code.

## Decision

One installable web app in React, and one server program in Fastify, both in TypeScript and in one repository. They share the rules and message shapes.

## Alternatives rejected

- **Native phone apps.** Better offline and notifications, but two or three codebases and app stores.
- **Next.js.** Popular, but it builds pages on the server, which works against an app that must open offline.
- **Python server.** A fine choice, but every rule, such as "what is overdue", would be written twice.

## Consequences

Easier: one language, one set of rules and one thing to run. Harder: an iPhone can't send saved thoughts while the app is closed. Changing language means a rewrite, though the database would stay. Revisit if people need notifications or background sending.
