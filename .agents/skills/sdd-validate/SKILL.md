---
name: sdd-validate
description: Prove a built feature meets its acceptance criteria on phone and desktop, using the check command, the running app and an independent code review. Use after sdd-implement finishes or when asked to validate feature NNN.
---

# Validate a feature

1. **Check.** Run `bash scripts/check.sh` on a clean tree. Paste the real result into `validation.md`.
2. **Trace.** Every acceptance criterion needs a test or a device check. List any that have neither.
3. **Use it.** Run the app and go through each Given/When/Then a person can see, on every device on the `Devices:` line:
   - phone size with touch only, upright and sideways
   - desktop size with keyboard and mouse

   Start as a first-time user with no instructions: is it obvious what to do? Include empty and error states. Save a screenshot of each. If you have no browser tool, say so and leave those rows for the owner.
4. **Still works.** Run through the main journey and the features next to this one, to catch anything that went missing.
5. **Independent review.** Take the reviewer from `docs/sdd/models.md` and start it with `delegate_task`, `role: "review"`. Give it the branch, base branch, `requirements.md` and `plan.md`. Ask for bugs, unmet criteria, security problems and drift from the architecture, with file and line. Ask it not to edit. If `docs/sdd/models.md` calls for both reviewers, start them at the same time with the same brief, and don't show either one the other's findings.
6. **Handle findings.** Confirm each one yourself. Fix real defects with a test first, then run the check again. If a finding shows the spec is wrong, stop and ask.
7. **Fill in** the rest of `validation.md`, including "Not verified".
   **Final verdict.** If this thread isn't on the "Think and judge" model in `docs/sdd/models.md`, start that model with `delegate_task`, `role: "review"`. Give it `requirements.md`, `validation.md` and the branch, and ask whether every criterion has real evidence and whether anything in "Not verified" should block the merge. Settle what it raises before handing over.
8. **Wrap up the records.** Do step 1 of `sdd-replan` on this branch now, so a "merge" finishes everything.

Set `Status: Validated` only when every criterion has passing evidence on every listed device. Commit it.

## Hand over

Make sure the preview link in `docs/PREVIEW.md` serves this branch, and open it yourself first. Then send:

- what works now, in one or two lines, with a phone and a desktop screenshot
- the preview link, and at most five things to try, each marked phone or desktop
- what you couldn't verify
- reply **merge** to finish, or tell me what's wrong

On "merge", continue with `sdd-replan` in this thread.
