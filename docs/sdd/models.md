# Models

Which model does each step. `next` and the review skills read this table. Change it here, not in the skills.
Checked against T3 Code's `orchestrator_capabilities` on 2026-12-15.

| Work | Steps | Provider instance | Model | Options |
|---|---|---|---|---|
| Think and judge | `spec-interview`, `sdd-foundation`, `spec-feature`, `sdd-plan`, `sdd-validate`, `sdd-replan` | `claudeAgent_claude_personal` | `claude-opus-5-5` | `effort: high` |
| Build | `sdd-implement`, `sdd-quickfix` | `opencode` | `opencode-go/deepseek-v4.1-flash` | `variant: high` |
| Independent review | `spec-review`, and the review inside `sdd-validate` | `antigravity` | `gemini-4-neon` | `thought_level: high` |
| Backup review | When the reviewer above fails | `opencode` | `opencode-go/glm-5.3-flash` | `variant: high` |

## Antigravity (Gemini)

Ready: yes

If Google starts refusing requests again ("Verify your account"), use the backup reviewer and tell the owner. Only they can clear it.

Tested on 2026-12-15 on real code with nine problems GLM had already found. Neon and Carbon each found seven of them, plus serious ones GLM hadn't listed. Neon took about 10 minutes and Carbon about 19. Their long lists mix serious and tiny findings, so check each one before acting on it.

The owner accepted on 2026-12-15 that "Enable Telemetry" may be on for that Google account. That means Google may use the code it sees to improve its products, and its staff may read it. Never send it secrets, `.env` files or real people's data.

Gemini 4 Neon also does two smaller jobs:

- **Both reviewers**, Neon and GLM, check features that touch sign-in, payments, personal data or deleting data.
- **Backup builder** when the builder above gets stuck. The backup reviewer then does the review.

Don't use the Orchestrator models here. They plan and then build in one go, and the kit already splits that between the owner's agreed plan and `sdd-implement`.

## Rules

- **Never use Grok.** The owner ruled it out.
- The reviewer must be a different model family from both the writer of the spec and the builder of the code. A second account with the same model does not count.
- If the reviewer fails, use the backup reviewer without asking, and say in the report which one did the review.
- If the builder fails the same check three times, or drifts from the plan, stop and recommend the backup builder, or the "Think and judge" model if Antigravity is failing.
- If Gemini built any of a feature, Gemini can't review it.
- If a model is missing from `orchestrator_capabilities`, say so and ask. Don't switch silently.
