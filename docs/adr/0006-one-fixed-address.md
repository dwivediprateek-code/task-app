# 0006 The live app has one address that doesn't change

- **Status:** Proposed
- **Date:** 2026-12-13
- **Decided by:** Recommended by the agent, waiting for the owner
- **Reversibility:** Costly

## Context

The app runs on the owner's computer for now (D-028), beside other apps that share its name and differ only by port number. Browsers tie saved data, sign-in and the Home Screen icon to the exact address, including the port.

## Decision

From feature 008 the live app gets its own unused Tailscale port and keeps it. The preview uses a different one. No existing link changes. The server takes its address from configuration.

## Alternatives rejected

- **Use the preview link for real use.** One less thing to run, but a half-built feature would sit on top of real tasks.
- **A path on an existing link.** Tidier, but it means editing another app's link.
- **Its own name on the network.** The cleanest separation, but more Tailscale setup than one person needs.

## Consequences

Easier: trying new features never touches real data. Harder: the address has a port number in it. Moving to a hosted server changes it once. People then sign in again, re-add the icon, and must have no unsent thoughts. Revisit before anyone else's account, when the app needs its own name anyway.
