---
name: sdd-replan
description: Close out a validated feature by updating the records, merging it and recommending what comes next. Use when the owner accepts a feature or says "merge", or asks what to build next.
---

# Wrap up a feature

Routine bookkeeping isn't a question for the owner. Do it, and report it in one line.

## 1. Records, on the feature branch

Compare what was built (`git diff` against the main branch) with `requirements.md` and `plan.md`. Then update:

- `specs/traceability.md`: test paths and status, taken from the criteria table of `bash scripts/review-packet.sh`. Fix orphans in both directions
- `specs/risks.md`: new debt, closed risks
- `specs/glossary.md`: new terms, and any concept that now has two names
- `specs/architecture.md`: only if a boundary moved
- `CHANGELOG.md`: one entry in user language
- `specs/roadmap.md`: mark it built

**Ask only if the built behaviour differs from the spec.** Say what differs and recommend fixing the code or changing the spec. Never quietly edit the spec to match the code.

Commit the records together with a `Spec: NNN` trailer.

## 2. Merge, when the owner says so

1. Set `Status: Done` in `requirements.md` and commit.
2. Check if the main branch moved since validation:
   - If main moved with code changes, merge main into the feature branch and run full `bash scripts/check.sh`.
   - If main did not move (or only added unrelated docs), skip the redundant full rerun — `bash scripts/check.sh --fast` is enough.
3. Merge into the main branch with `--no-ff`, then run `bash scripts/check.sh --fast` on main (full matrix runs in CI on push; only run full `check.sh` on main if step 2 had conflicts). If it fails, undo your merge and say what broke.
4. Push only if they said "merge and push". Then watch CI and report the result.
5. Restart the preview from the main branch, so the link shows the merged version.

If the owner stops you, finish or undo the edit you're on, so no half-done change is left behind. Say which you did.

## 3. What next

Recommend the next feature in three lines or fewer, and say if this one taught us to reorder the roadmap.
End with: reply **next** to start it.
