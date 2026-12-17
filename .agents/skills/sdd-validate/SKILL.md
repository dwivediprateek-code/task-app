---
name: sdd-validate
description: Prove a built feature meets its acceptance criteria on phone and desktop, using the check command, the running app and an independent code review. Use after sdd-implement finishes or when asked to validate feature NNN.
---

# Validate a feature

When running on the **Check** model (Neon), you are **strictly read-only on product code** — you check, walk the app, review code and visuals, write `validation.md` / records, and delegate any product-code fixes back to the feature's Builder (`Build, risky` or `Build, simple`). That keeps *"Claude and DeepSeek write, Google checks"* airtight.

1. **Check.** Run `bash scripts/check.sh` once on a clean tree (if `sdd-implement` already ran it on the exact same HEAD commit with a clean tree and printed the output, you don't need to re-run it before reviewing). Paste the real result into `validation.md`.
2. **Trace.** Every acceptance criterion needs a test or a device check. List any that have neither.
3. **Use it.** Run the app and go through each Given/When/Then a person can see, on every device on the `Devices:` line:
   - phone size with touch only, upright and sideways
   - desktop size with keyboard and mouse

   Start as a first-time user with no instructions: is it obvious what to do? Include empty and error states, in light and dark mode if supported. Save a screenshot of each. If you have no browser tool, say so and leave those rows for the owner.
4. **Still works.** Run through the main journey and the features next to this one, to catch anything that went missing.
5. **Independent review (two distinct lenses).**
   - **Who runs it:** If this thread is on Neon (and Neon edited zero product code), perform both lenses directly — do **not** delegate Neon to Neon. If this thread fell back to a Claude backup, delegate both lenses to Neon (`delegate_task`, `role: "review"`, no edits). If `docs/sdd/models.md` calls for a second reviewer (sensitive features), run `glm-5.3-flash` in parallel with the same brief without sharing findings.
   - **Lens A — Staff engineer (correctness & security):** inspect the branch diff against main, `requirements.md`, `plan.md`, `specs/architecture.md` and `docs/sdd/security-rules.md` for bugs, unmet criteria, security/privacy problems, cross-feature regressions and architecture drift, with file and line.
   - **Lens B — Design director (visual & UX craft):** for any feature a person can see, read `docs/sdd/design-craft.md` and `docs/sdd/ui-rules.md`, then grade the phone and desktop screenshots (light and dark) side-by-side against `specs/product/screens.md` and the approved design reference using the **10-point Visual Craft Scorecard**. A **Fail** on a row that blocks goes into the Builder fix batch. Taste rows are at most **Polish**: list them in `validation.md` for the owner and don't send them to the Builder unless the owner asks. If the project has a side-by-side picture script (such as `scripts/look-compare.ts`), run it and put the pictures in the hand-over. A new or changed screenshot baseline is accepted only with the owner's yes, recorded in `validation.md`.
6. **Handle findings in ONE batch.** Confirm each finding yourself; drop wrong ones with reasons. If a finding shows the spec is wrong, stop and ask. Otherwise:
   - Bundle **all** confirmed code/CSS/test defects into a single clear brief and delegate the fixes to the feature's Builder (`Build, risky` if the feature is risky, else `Build, simple`) with `delegate_task`, requiring a failing test first for every behaviour defect and `--feature` checks before returning.
   - When the Builder returns, review its fix diff yourself and re-run full `bash scripts/check.sh` **once** (for a docs/comment-only fix, `bash scripts/check.sh --fast` is enough — never re-run the full browser suite for a comment edit).
7. **Fill in** the rest of `validation.md`, including Visual & UX critique and "Not verified".
   **Final verdict, risky features only** (risky as defined in `docs/sdd/models.md`). For a simple feature, the review in step 5 is the verdict, so skip this. For a risky one: if this thread isn't on the "Think and judge" model in `docs/sdd/models.md`, start that model with `delegate_task`, `role: "review"`. Give it `requirements.md`, `validation.md` and the branch, and ask whether every criterion has real evidence and whether anything in "Not verified" should block the merge. Settle what it raises before handing over.
8. **Wrap up the records.** Do step 1 of `sdd-replan` on this branch now, so a "merge" finishes everything.

Set `Status: Validated` only when every criterion has passing evidence on every listed device. Commit it.

## Hand over

Make sure the preview link in `docs/PREVIEW.md` serves this branch, and open it yourself first. Then send:

- what works now, in one or two lines, with a phone and a desktop screenshot
- the preview link, and at most five things to try, each marked phone or desktop
- what you couldn't verify
- reply **merge** to finish, or tell me what's wrong

On "merge", continue with `sdd-replan` in this thread.
