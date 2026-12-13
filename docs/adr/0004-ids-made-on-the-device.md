# 0004 IDs are made on the device

- **Status:** Accepted
- **Date:** 2026-12-13
- **Decided by:** Owner, by freezing the spec (R-003 and data model)
- **Reversibility:** One-way door

## Context

A thought caught offline may be sent twice if the connection drops halfway. It must still appear once.

## Decision

Every record's ID is a UUIDv7, a long random ID that starts with the time. Tasks get theirs on the device, and sending the same one again returns the first result. An ID that belongs to another account is refused without saying why.

## Alternatives rejected

- **Numbers handed out by the server.** Shorter, but they need a connection and reveal how many records exist.
- **Fully random IDs.** They work, but slow the database down slightly as it grows.

## Consequences

Easier: safe retries, and offline catching later without changing the data. Harder: IDs are long in web addresses, and show when something was created. Changing it later means rewriting every record and link.
