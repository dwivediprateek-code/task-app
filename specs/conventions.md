# Conventions

Tools enforce what they can. This covers the rest.

## Names and files

- Files are `kebab-case.ts`, components are `PascalCase` inside them, and tables and columns are `snake_case`. Use the words in the [glossary](glossary.md).
- Code is grouped by area (`tasks`, `projects`), not by kind (`controllers`, `utils`).
- A rule test sits beside its file: `stuck.ts`, `stuck.test.ts`. Tests that need a database are in `tests/server`, and browser tests are in `tests/browser`.
- Comments say why, and cite the rule when it isn't obvious: `// R-007: later projects hide their tasks`.

| Good | Bad |
|---|---|
| `src/server/features/projects/finish-project.ts` | `src/utils/helpers2.ts` |
| `dueOn: "2027-01-17"` | `deadline: new Date()` |

## Rules live in one place

Order, stuck, due words and reset weeks are pure functions in `src/shared`. They take today as an input and never read the clock.

```ts
// Good
isOverdue(task, today);
// Bad: changes at midnight in the server's time zone, and can't be tested
task.dueOn < new Date().toISOString();
```

## Database

Only `withAccount` gives out a product connection. Migrations are numbered SQL, never edited once merged, and each says how to undo it. One that removes or rewrites data needs the owner's yes.

```ts
// Good: the database shows only this account's rows
await withAccount(accountId, (db) => db.selectFrom("tasks").selectAll().execute());
// Bad: relies on remembering a filter every time
await pool.query("select * from tasks where account_id = $1", [accountId]);
```

Every new product table arrives in the same migration as its `account_id`, its rule and its links that include the account.

## Errors

- Expected problems are typed results with a code. Surprises are thrown, logged and shown as "Something went wrong".
- Someone else's record and a missing one give the same 404 answer.
- The screen never loses what was typed. It says it wasn't saved and offers "Try again".

```ts
// Good
return { ok: false, code: "already_sorted" };
// Bad: hides the failure, so the person thinks it saved
try { await save(); } catch {}
```

## Logs

Log the route, result, time taken and record ID. Never log words, notes, names, emails, passwords, cookies or request bodies.

```ts
// Good
log.info({ route: "sortTask", taskId, ms }, "sorted");
// Bad
log.info({ body: request.body }, "sorting");
```

## Screens

- Use real buttons, links, inputs and dialogs. Colours and sizes come from tokens.
- Everything works by touch, mouse and keyboard. Nothing depends on hover, swipe or a long press.
- Wording is short, plain and in sentence case.

```tsx
// Good
<button type="submit">File it</button>
// Bad: the keyboard and screen readers can't use it
<div onClick={file}>File it</div>
```

## Tests

| Kind | For |
|---|---|
| Rule tests | Everything in `src/shared`, including midnight, clock changes and time zones |
| Server tests | Every route on a real PostgreSQL, including a try from a second account |
| Browser tests | Each acceptance criterion a person can see, run twice: phone with touch, desktop with keyboard and mouse |

Browser tests import `test` from `tests/browser/app-test.ts`. Its `use(control)` taps on a phone and presses Enter on a desktop, and `expectAccessible()` checks contrast, labels and 44-pixel targets. Every test also fails on a page error or a request to another site.

Name each test after its criterion, and use a fixed clock.

```ts
// Good
test("AC-002.3 ticking the last task can be undone for 5 seconds", ...);
// Bad
test("works", ...);
```

## Never, because other apps share this computer

- Don't listen on anything except `127.0.0.1`.
- Don't send HSTS or `Clear-Site-Data`.
- Don't use a cookie name that isn't in [architecture](architecture.md).
- Don't call `tailscale serve` directly. Use `scripts/preview-link.sh`.
- Don't touch a container, volume or service whose name doesn't start with `taskapp-`.
