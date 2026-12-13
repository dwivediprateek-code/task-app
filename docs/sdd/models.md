# Models

Which model does each step. `next` and the review skills read this table. Change it here, not in the skills.
Checked against T3 Code's `orchestrator_capabilities` on 2026-12-13.

| Work | Steps | Provider instance | Model | Options |
|---|---|---|---|---|
| Think and judge | `spec-interview`, `sdd-foundation`, `spec-feature`, `sdd-plan`, `sdd-validate`, `sdd-replan` | `claudeAgent_claude_personal` | `claude-opus-5-5` | `effort: high` |
| Build | `sdd-implement`, `sdd-quickfix` | `opencode` | `opencode-go/deepseek-v4.1-flash` | `variant: high` |
| Independent review | `spec-review`, and the review inside `sdd-validate` | `opencode` | `opencode-go/glm-5.3-flash` | `variant: high` |

Backup reviewer: `opencode`, `opencode-go/gemini-4-argon`. Approved by the owner: no

## Rules

- **Never use Grok.** The owner ruled it out.
- The reviewer must be a different model family from both the writer of the spec and the builder of the code. A second account with the same model does not count.
- If the reviewer fails, use the backup without asking once the line above says yes. Until then ask, and record a yes here.
- If the builder fails the same check three times, or drifts from the plan, stop and recommend moving that feature to the "Think and judge" model.
- If a model is missing from `orchestrator_capabilities`, say so and ask. Don't switch silently.
