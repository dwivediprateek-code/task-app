import { useRef, useState } from "react";
import { uuidv7 } from "uuidv7";
import { messages } from "../../../shared/messages.ts";
import { checkCard } from "../../../shared/sort-card.ts";
import { useConnection } from "../../data/connection.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { stepDrafts, useStepDraft } from "../../data/step-drafts.ts";
import { usePlaces } from "../../data/use-places.ts";
import { Button } from "../../ui/button.tsx";
import { StepForm, type StepProblems } from "../../ui/step-form.tsx";

/** AC-004.2: a step is a Ready task in the project, and the box clears for the next one. */
export function AddStep({ accountId, projectId }: { accountId: string; projectId: string }) {
  const places = usePlaces(accountId);
  const online = useConnection().online;
  const draft = useStepDraft(projectId);
  const [open, setOpen] = useState(false);
  const [problems, setProblems] = useState<StepProblems>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const newId = useRef<string | null>(null);

  async function add() {
    if (saving) return;

    const check = checkCard({ words: draft.words, placeId: draft.placeId });
    const found: StepProblems = {
      ...(check.fields.words === "missing" ? { words: messages.wordsMissing } : {}),
      ...(check.fields.words === "too_long" ? { words: messages.wordsTooLong(check.remove) } : {}),
      ...(check.fields.placeId === "missing" ? { placeId: messages.placeMissing } : {}),
    };
    if (found.words || found.placeId) {
      setProblems(found);
      return;
    }

    const id = newId.current ?? uuidv7();
    newId.current = id;
    setSaving(true);
    setProblem(null);
    const answer = await projectChanges.addStep({
      projectId,
      id,
      words: draft.words,
      placeId: draft.placeId as string,
    });
    setSaving(false);

    if (answer.ok) {
      newId.current = null;
      setProblems({});
      stepDrafts.clear(projectId);
      return;
    }
    if (answer.code === "invalid" && answer.fields) {
      setProblems({
        ...(answer.fields["words"] === "missing" ? { words: messages.wordsMissing } : {}),
        ...(answer.fields["words"] === "too_long" ? { words: "Shorten the first step." } : {}),
        ...(answer.fields["placeId"] ? { placeId: messages.placeMissing } : {}),
      });
      return;
    }
    if (answer.code === "place_not_found") {
      setProblems({ placeId: "That place is no longer there." });
      void places.refetch();
      return;
    }
    if (answer.code === "project_not_active") {
      setProblem("This project isn't active any more.");
      return;
    }
    if (answer.code === "not_found") {
      setProblem("That project is gone.");
      return;
    }
    setProblem("Not saved. Your step is still here.");
  }

  if (!open) {
    return (
      <Button type="button" variant="quiet" needsConnection={!online} onClick={() => setOpen(true)}>
        Add a step
      </Button>
    );
  }

  return (
    <StepForm
      words={draft.words}
      placeId={draft.placeId}
      places={places.data ?? []}
      problems={problems}
      saving={saving}
      problem={problem}
      onWords={(value) => {
        stepDrafts.setWords(projectId, value);
        setProblems((now) => ({ ...now, words: undefined }));
      }}
      onPlace={(value) => {
        stepDrafts.setPlace(projectId, value);
        setProblems((now) => ({ ...now, placeId: undefined }));
      }}
      onSubmit={() => void add()}
      onRetry={() => void add()}
      onCancel={() => {
        setOpen(false);
        setProblems({});
        setProblem(null);
      }}
      needsConnection={!online}
    />
  );
}
