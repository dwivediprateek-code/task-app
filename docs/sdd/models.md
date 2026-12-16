# Models

Which model does each step. `next` and the review skills read this table. Change it here, not in the skills.
Checked against T3 Code's `orchestrator_capabilities` on 2026-12-17, and tested on this project's own code that day (see "How these were chosen").

| Work | Steps | Provider instance | Model | Options |
|---|---|---|---|---|
| Think and judge | `spec-interview`, `sdd-foundation`, `spec-feature`, `sdd-plan`, the final verdict in `sdd-validate` | `claudeAgent_claude_personal` | `claude-opus-5-5` | `effort: high` |
| Build, simple | `sdd-implement`, `sdd-quickfix` | `opencode` | `opencode-go/deepseek-v4.1-flash` | `variant: high` |
| Build, risky | `sdd-implement` for a risky feature (below) | `antigravity` | `claude-sonnet-5-5` | `thought_level: high` |
| Check | `sdd-validate`, and `sdd-replan` after it in the same thread | `antigravity` | `claude-sonnet-5-5` | `thought_level: medium` |
| Status | Helper tasks only: what's next, unmerged branches, whether they merge cleanly | `antigravity` | `gemini-4-hydrogen` | `thought_level: medium` |
| Independent review | `spec-review`, and the review inside `sdd-validate` | `antigravity` | `gemini-4-neon` | `thought_level: high` |
| Backup review | When the reviewer above fails | `opencode` | `opencode-go/glm-5.3` | `variant: high` |
| Last-resort review | When both reviewers above fail | `claudeAgent_claude_personal` | `claude-opus-5-5` | `effort: high` |

A feature is **risky** if its requirements or plan touch saving, retrying, syncing, offline use, two devices, sign-in, personal data or deleting data. If unsure, it is risky.

## Backups

| Work | Backup |
|---|---|
| Think and judge | `claude-opus-5-5` on `claudeAgent` (the other Claude account) |
| Build, simple | Build, risky |
| Build, risky | `claude-sonnet-5-5` on `claudeAgent_claude_personal`, `effort: high` |
| Check | `claude-sonnet-5-5` on `claudeAgent_claude_personal`, `effort: medium` |
| Status | `claude-sonnet-5-5` on `claudeAgent_claude_personal`, `effort: low` |
| When stuck on a hard bug | `claude-opus-5-5`, `effort: max` |

## Rules

- **Never use** Grok (anywhere, including inside OpenCode), Claude Fable, Kimi K3.1 Pro, Gemini 4 Carbon, the Orchestrator models, or OpenCode's free and experimental models. The owner ruled out Grok, Fable and Kimi; Carbon found no more than Neon, took twice as long and costs about three times the quota; the Orchestrator models plan and build in one go, skipping the owner's agreed plan; the free models change often and their privacy terms vary.
- The reviewer must be a different model family from both the writer of the spec and the builder of the code. A second account with the same model does not count.
- If the reviewer fails, use the backup reviewer without asking, and say in the report which one did the review. The last-resort review is the same family as the spec writer, so its report says "not independent".
- **Neon's review comes first on Google quota.** Risky builds, checks and status tasks share that quota. If Antigravity refuses for quota, move those to their backups and keep Neon for review.
- **Features that touch sign-in, payments, personal data or deleting data are reviewed by both Neon and GLM-5.3, and wait for Neon.** A review without Neon is not enough to merge them.
- If the builder fails the same check three times, or drifts from the plan, stop and recommend its backup.
- If Gemini built any of a feature, Gemini can't review it.
- If a step's thread lacks a tool the step needs (such as `delegate_task` for the review, or the preview tools), stop and say so. Don't carry on in a way the skill doesn't describe; rerun the step on its backup.
- Treat a status report from Hydrogen as a draft: check anything it claims before acting on it.
- If a model is missing from `orchestrator_capabilities`, say so and ask. Don't switch silently.

## Antigravity (Google)

Ready: yes

If Google starts refusing requests again ("Verify your account"), use the backups and tell the owner. Only they can clear it.

The owner accepted on 2026-12-15 that "Enable Telemetry" may be on for that Google account. That means Google may use the code it sees to improve its products, and its staff may read it. This covers every model run through Antigravity, Claude ones included. Never send it secrets, `.env` files or real people's data.

## How these were chosen

- **2026-12-15, reviewers.** On the weekly reset (feature 006) with nine known problems, Neon and Carbon each found seven, plus serious ones nobody had listed. Neon took about 10 minutes and Carbon about 19. Their long lists mix serious and tiny findings, so check each one before acting on it.
- **2026-12-17, backup reviewer.** Same code and brief. GLM-5.3 found two of the nine (one partly) plus three real ones, including a serious one; GLM-5.3-Flash found two, both partly, plus two. Neither found the lost project, the missing due tasks or the other-account check. GLM-5.3 has the larger allowance, so it replaced Flash, but no GLM model is a substitute for Neon.
- **2026-12-17, builders.** Sonnet through Antigravity and Sonnet through Claude each fixed the same two "Try again" bugs in a copy of feature 006. Both passed hidden tests on phone and desktop. Antigravity's change was smaller and stopped at the commit hook; Claude's wrote more tests and looked wider. Equal quality, so the build runs on Google quota.
- **2026-12-17, status.** Hydrogen correctly reported the next step, an unmerged branch, its eight conflicting files and two clashing decision numbers. Its list of its own tools didn't match Sonnet's in the same harness, so its claims are checked before use.
