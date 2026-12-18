# Mission

**Purpose.** Help someone whose to-do lists always go stale keep one they trust: catch every thought, sort each into a clear first step, work from the place they're in, and reset once a week.

**Audience.** People who have tried several to-do apps and gave up. In version 1 that is one person, the owner.

**Gear:** `commercial-mvp` (see [stages](../docs/sdd/stages.md)). Set on 2026-12-18 to keep the checks the product already had, because accounts are separate and it may be sold. `personal-mvp` would match version 1's single user and drop the second reviewer, the Opus verdict, screenshot tests and the 4-browser CI; that is the owner's call.

**Stage.** An MVP that one real person will rely on every day. This sets the rigor:

| Area | Level | Why |
|---|---|---|
| Keeping accounts apart, passwords, not losing tasks | Full | Very hard to repair later (D-018, D-029) |
| Phone and desktop, accessibility | Full | Both are in the spec (R-011, N-002) |
| Scale, uptime, monitoring | Light | One computer and one person |
| Backups, export, policies | Parked | Owner's decision (D-029, D-042) |

**Version 1 is done when**

- every requirement in the [product spec](product/spec.md) is `Done` in [traceability](traceability.md)
- the owner uses it for real, on a phone and a desktop
- Settings can show "Resets finished: N of the last 6 weeks"

**It worked if** the owner finishes a counted weekly reset in 4 of the first 6 weeks, by 28 February 2027. The dates that follow from this are in the [roadmap](roadmap.md).
