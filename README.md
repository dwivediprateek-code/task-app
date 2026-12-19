# Task app

A private, offline-capable personal task system built for people whose lists go stale — catch a thought in one box, sort loose ends into clear first steps, work by place, and reset once a week.

[![Check](https://github.com/dwivediprateek-code/task-app/actions/workflows/check.yml/badge.svg)](https://github.com/dwivediprateek-code/task-app/actions/workflows/check.yml)
![Node 22](https://img.shields.io/badge/Node.js-22.23.3-339933?logo=node.js&logoColor=white)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6.0.3-3178C6?logo=typescript&logoColor=white)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18.7-4169E1?logo=postgresql&logoColor=white)

> **v1.0.0** — All 11 planned v1 features are built, verified across desktop and phone browsers, and running live.

---

## Screenshots

*All screenshots below come directly from the CI-verified visual baselines (`npm run test:look`) and adapt automatically to GitHub's light and dark themes.*

### Ready — Desktop

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-desktop/ready-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-desktop/ready-light.png">
  <img alt="Ready screen on desktop showing tasks grouped by colour-coded places" src="tests/browser/look-baselines/look-desktop/ready-light.png" width="100%">
</picture>

### Sorting & Settings — Desktop

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Sort card</strong> — one loose end at a time: first step, who, place, project, and dates.<br><br>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-desktop/sorting-dark.png">
        <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-desktop/sorting-light.png">
        <img alt="Sort card on desktop" src="tests/browser/look-baselines/look-desktop/sorting-light.png" width="100%">
      </picture>
    </td>
    <td width="50%" valign="top">
      <strong>Settings</strong> — custom places (up to 8, drag-to-reorder), reset day, time zone, password, and shortcuts.<br><br>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-desktop/settings-dark.png">
        <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-desktop/settings-light.png">
        <img alt="Settings screen on desktop" src="tests/browser/look-baselines/look-desktop/settings-light.png" width="100%">
      </picture>
    </td>
  </tr>
</table>

### Phone — Thumb-first navigation

<table>
  <tr>
    <td align="center" width="33%">
      <strong>Ready</strong><br><br>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-phone/ready-dark.png">
        <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-phone/ready-light.png">
        <img alt="Ready screen on phone" src="tests/browser/look-baselines/look-phone/ready-light.png" width="260">
      </picture>
    </td>
    <td align="center" width="33%">
      <strong>Sorting</strong><br><br>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-phone/sorting-dark.png">
        <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-phone/sorting-light.png">
        <img alt="Sorting screen on phone" src="tests/browser/look-baselines/look-phone/sorting-light.png" width="260">
      </picture>
    </td>
    <td align="center" width="33%">
      <strong>Settings</strong><br><br>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-phone/settings-dark.png">
        <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-phone/settings-light.png">
        <img alt="Settings screen on phone" src="tests/browser/look-baselines/look-phone/settings-light.png" width="260">
      </picture>
    </td>
  </tr>
</table>

<details>
  <summary>More screens (Unsorted &amp; Sign in)</summary>
  <br>
  <table>
    <tr>
      <td width="50%" valign="top">
        <strong>Unsorted</strong><br><br>
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-desktop/unsorted-dark.png">
          <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-desktop/unsorted-light.png">
          <img alt="Unsorted screen on desktop" src="tests/browser/look-baselines/look-desktop/unsorted-light.png" width="100%">
        </picture>
      </td>
      <td width="50%" valign="top">
        <strong>Sign in</strong><br><br>
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="tests/browser/look-baselines/look-desktop/sign-in-dark.png">
          <source media="(prefers-color-scheme: light)" srcset="tests/browser/look-baselines/look-desktop/sign-in-light.png">
          <img alt="Sign in screen on desktop" src="tests/browser/look-baselines/look-desktop/sign-in-light.png" width="100%">
        </picture>
      </td>
    </tr>
  </table>
</details>

---

## What's in v1

- **Catch thoughts anywhere** — One catch box at the top of every screen. Works with no connection: thoughts are saved to IndexedDB on the device first, shown immediately as *Waiting to send*, and synced in order once reconnected.
- **Sort loose ends one at a time** — Oldest first on a single focused card: rewrite into a clear first step (keeping the original wording in the note), pick **Me** or **Someone else**, choose a **Place**, attach a **Project**, or set dates — with full undo.
- **Ready by place** — Desktop shows colour-coded columns side by side; phone stacks collapsible place bands with counts. Ticking a task saves immediately with a 5-second undo window.
- **Projects & stuck detection** — Group tasks into projects with an optional *Done when* line. Projects with no active step are flagged first; finishing the last step of a project prompts *"What's next?"* without stealing focus.
- **Other lists** — **With others** (with handover date), **Coming back**, **Later**, **Done** (last 90 days), and **Trash** (auto-empties after 30 days).
- **Dates & time zones** — Due dates (overdue highlighted and sorted first) and *bring back on* dates that hide tasks until the chosen day. Dates follow the account's time zone, never the device's.
- **Guided 5-step Weekly reset** — Sort loose ends, review last/next week, unstick every project, chase what's with others, and review Later. Pause and resume within 7 days on any device, with a running *"Resets finished: X of the last 6 weeks"* tally in Settings.
- **Custom places & Settings** — Up to 8 places in 8 colour swatches (with automatic colour swap), drag or keyboard reordering, time zone switcher, and configurable weekly reset day.
- **Offline & Home Screen** — Installable PWA with its own icons, full-version service worker caching, offline read of last-loaded lists, and clean version reloads that never lose typed text.
- **Light & dark mode** — Follows the device until toggled, persists per device (including offline and signed out), and respects `prefers-reduced-motion`.
- **Account safety** — `scrypt` password hashing, rate-limited sign-in and password changes, session invalidation on password change, and owner CLI tools for one-time reset links and account removal.

---

## Keyboard shortcuts

Shortcuts are enabled on desktop by default and can be toggled in Settings.

| Shortcut | Action |
|---|---|
| `N` | Catch a thought |
| `S` | Sort loose ends |
| `W` | Weekly reset |
| `G` then `R` | Go to Ready |
| `G` then `U` | Go to Unsorted |
| `G` then `P` | Go to Projects |
| `G` then `L` | Go to Later |
| `1` – `8` | Choose a place on a card |
| `Ctrl` / `Cmd` + `Enter` | File the card |
| `?` | Show shortcut list |

---

## Architecture & security

One TypeScript codebase, one Fastify server, and one PostgreSQL database — no external queues, no third-party fonts, no tracking.

```mermaid
flowchart LR
  P[Phone browser / PWA] -->|HTTPS| T[Tailscale]
  D[Desktop browser] -->|HTTPS| T
  T -->|127.0.0.1| S[Fastify server]
  S -->|product role + RLS| DB[(PostgreSQL 18)]
  S -->|accounts role| DB
  P -.-> Q1[(IndexedDB queue & cache)]
  D -.-> Q2[(IndexedDB queue & cache)]
```

Key design guarantees:

- **Database-enforced privacy (RLS):** Every product table carries `account_id` with PostgreSQL Row-Level Security. Three least-privilege DB roles (`owner`, `accounts`, `product`) isolate credentials from task data, and automated tests verify every route against a second account.
- **Origin & cross-tab safety:** Random 256-bit session tokens stored only as hashes in `HttpOnly` cookies (`__Host-*`), origin checks on mutations, and per-tab account headers so switching accounts in another tab never writes to the wrong account.
- **Strict module boundaries:** `dependency-cruiser` enforces clean layers (`src/shared`, `src/server/features/*`, `src/web/ui`, `src/web/data`, `src/web/features/*`, `src/web/service-worker`) on every commit.
- **Design-token enforcement:** `tokens.css` is the single source of truth for colours, radii, and type sizes — verified by automated token checks and 20 Dockerized Playwright screenshot baselines.

See [specs/architecture.md](specs/architecture.md) and the decision records in [docs/adr/](docs/adr/) for details.

---

## Tech stack

| Layer | Technology |
|---|---|
| **Runtime & language** | Node.js `22.23.3`, TypeScript `6.0.3` |
| **Server & API** | Fastify `5.12.8`, Zod `4.6.7`, Kysely `0.29.8`, `pg` `8.23.1`, `uuidv7`, `temporal-polyfill` |
| **Database** | PostgreSQL `18.7` (Docker, plain SQL migrations in `migrations/`) |
| **Frontend** | React `19.3.1`, React Router `8.5.3`, TanStack Query `5.108.4`, `idb` `8.0.4`, Vite `8.4.0` |
| **Typography** | Self-hosted Plus Jakarta Sans (`@fontsource/plus-jakarta-sans`) |
| **Quality & testing** | Biome, Vitest + `fast-check`, Playwright + `@axe-core/playwright`, `dependency-cruiser`, `secretlint` |

---

## Getting started

### Prerequisites

- **Node.js** `22.23.3` (`>=22.23.3 <23`)
- **Docker** (for the local PostgreSQL 18 container and visual baseline tests)

### Local setup

```bash
# 1. Install exact dependencies and create .env from .env.example
bash scripts/setup-worktree.sh

# 2. Start PostgreSQL, run migrations, and launch the dev server + web UI
npm run dev
```

To test the built PWA locally (service worker, manifest, offline catching, and version updates):

```bash
bash scripts/dev.sh --built
```

### Common commands

| Command | What it does |
|---|---|
| `npm run dev` | Start local Postgres, API server, and Vite dev server |
| `bash scripts/check.sh --fast` | Fast static checks: spec gate, lint, typecheck, boundaries, secrets, ruled-out words, design tokens (~10s) |
| `bash scripts/check.sh` | Full verification suite: `--fast`, Vitest (real Postgres), Playwright (desktop + phone + axe), and visual look checks |
| `npm run test` | Run Vitest unit & database integration tests (requires `npm run db`) |
| `npm run test:browser` | Run Playwright end-to-end & accessibility tests |
| `npm run test:look` | Run the 20 visual regression screenshot checks in Docker |
| `npm run format` | Auto-format with Biome |
| `npm run password-link -- user@example.com` | Generate a 1-hour one-time password reset link |
| `npm run remove-account -- user@example.com` | Permanently delete an account after email confirmation |

---

## Documentation map

| Document | Contents |
|---|---|
| [CHANGELOG.md](CHANGELOG.md) | User-facing release history |
| [docs/PREVIEW.md](docs/PREVIEW.md) | Preview environment ports, Tailscale link, and account commands |
| [docs/LIVE.md](docs/LIVE.md) | Live deployment, `livectl`, backups, rollback, and service-worker off switch |
| [specs/product/spec.md](specs/product/spec.md) | Frozen v1 product specification |
| [specs/architecture.md](specs/architecture.md) | System architecture, state ownership, and RLS model |
| [specs/tech-stack.md](specs/tech-stack.md) | Dependency choices, versions, and rationale |
| [specs/roadmap.md](specs/roadmap.md) | Completed v1 phases and future Phase 3 scope |
| [docs/adr/](docs/adr/) | Architecture Decision Records (`0001`–`0010`) |

---

## License

MIT, see [LICENSE](LICENSE).
