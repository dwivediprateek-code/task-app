# Tech stack

Checked 2026-12-13 by installing these exact versions together on this computer. `npm audit` found no known problems. Each npm version had been public for at least two weeks, which lowers the risk of a hijacked release.

**In one line:** one language (TypeScript) for everything, one small server program, and one PostgreSQL database.

## Runs the product

| Choice | Version | Why | Rejected |
|---|---|---|---|
| Node.js | 22.23.3 | Already installed, and your other apps use it. Security fixes end 30 April 2027, see [risks](risks.md) | 24 or 26: supported for longer, but means a second Node beside the one your apps share |
| PostgreSQL, in its own Docker container | 18.7 (`postgres:18.7-alpine`) | The database itself can refuse to show one account's rows to another, which R-002 asks for. Supported until November 2030 | SQLite: simpler to run, but can't enforce that. 19.0: a few weeks old. Sharing the PostgreSQL another app uses: ties the two together |
| Fastify, with static, cookie and helmet | 5.12.8, 11.0.0, 11.1.5, 13.2.0 | Small, mature web server | Next.js: built for public websites, and harder to use offline |
| React | 19.3.1 | The most widely known way to build this kind of screen | Svelte, Solid: fewer people and agents know them well |
| React Router | 8.5.3 | Links, back button, one address per screen | Own code: easy to get subtly wrong |
| TanStack Query | 5.108.4 | Keeps lists fresh every 60 seconds and on return (R-011) | A full sync engine: far more than D-035 and D-037 need |
| Kysely with pg | 0.29.8, 8.23.1 | Type-checked database code that stays close to SQL, plus plain SQL migrations | Drizzle: its migration tool currently pulls in a part with a known security warning. Prisma: heavier, and awkward with per-account rules |
| Zod | 4.6.7 | One description of each message, checked on both sides | Checking by hand |
| uuidv7 | 1.2.1 | IDs made on the device (ADR 0004) | Numbers from the server: can't work offline |
| temporal-polyfill | 1.0.9 | Correct days and time zones | Built-in dates: a known source of midnight bugs. Node 22 has no newer built-in |
| idb | 8.0.4 | Saves unsent thoughts on the device (feature 010) | Simpler browser storage: smaller, and can't save safely from two tabs |
| Plus Jakarta Sans font, `@fontsource/plus-jakarta-sans` (from feature 011, replacing Overpass) | 5.3.1 | Served by the app, so nothing goes to a font company | Google Fonts: an outside request |

Passwords use scrypt, which is built into Node, so no extra package. One check takes about a quarter of a second here, which is slow on purpose.

The offline part (feature 010) is about one page of our own code. The usual plugin adds about 300 packages and four security warnings, for something we use very little of.

## Builds and checks it

| Choice | Version | Job |
|---|---|---|
| TypeScript | 6.0.3 | Strict type checking. Not 7.0: the boundary checker doesn't support it yet |
| Vite, React plugin, tsx | 8.4.0, 6.3.0, 4.23.15 | Development server and builds |
| Biome | 2.6.9 | Formatting and strict linting in one tool |
| Vitest, fast-check | 5.1.2, 4.11.0 | Rule tests, and database tests on a real PostgreSQL |
| Playwright, with axe | 1.65.1, 4.14.1 | Phone and desktop browser tests, and accessibility checks. Its browsers are already on this computer |
| dependency-cruiser | 18.9.0 | Fails if code crosses the lines in [architecture](architecture.md) |
| secretlint | 14.1.0 | Finds passwords and keys before they are committed |
| npm, npm audit | 10.9.9 | Installs exact versions, flags known security problems |
| Types for Node, React, React DOM, pg | 22.20.7, 19.3.3, 19.3.0, 8.23.1 | Type information only |

## Licences and upkeep

All are free. Most are MIT or Apache 2.0. idb is ISC, axe is MPL 2.0, the font is OFL 1.1 and PostgreSQL has its own similar licence. None stops you selling the app. Every package has had a release in 2026.

## Rules

- Exact versions only, with the lockfile committed.
- `playwright-core` is pinned to the same version as Playwright, because axe otherwise brings a second one.
- A new dependency needs the owner's yes, with its upkeep, licence and alternatives.
- Kysely is still below version 1.0, so read its release notes before every upgrade.
