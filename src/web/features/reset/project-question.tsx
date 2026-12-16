import { useEffect, useRef, useState } from "react";
import { uuidv7 } from "uuidv7";
import { messages } from "../../../shared/messages.ts";
import { finishQuestion } from "../../../shared/projects.ts";
import { checkCard } from "../../../shared/sort-card.ts";
import { checkWithWhom } from "../../../shared/with-whom.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { sendableStep, stepDrafts, useStepDraft } from "../../data/step-drafts.ts";
import { usePlaces } from "../../data/use-places.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { StepForm, type StepProblems } from "../../ui/step-form.tsx";
import { answeredElsewhere, type ResetNotice } from "./notice.ts";
import "./reset.css";

/**
 * AC-006.11: an answer took an active project's last next step, so before the next item the reset
 * asks "What's next for (project)?" as Ready does. Not now never stops the reset from counting.
 */
export function ProjectQuestion({
  accountId,
  project,
  onDone,
  onNotice,
}: {
  accountId: string;
  project: { id: string; name: string };
  onDone: () => void;
  onNotice: (notice: ResetNotice) => void;
}) {
  const places = usePlaces(accountId);
  const draft = useStepDraft(`question:${project.id}`);
  const [fields, setFields] = useState<StepProblems>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishProblem, setFinishProblem] = useState<string | null>(null);
  const [choice, setChoice] = useState<{
    counts: { tasks: number; done: number };
    chosen: "finish" | "keep" | null;
  } | null>(null);
  const newId = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const who = draft.who === "someone";

  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function add() {
    if (saving) return;
    const found: StepProblems = {};
    const check = checkCard({ words: draft.words, placeId: who ? "someone" : draft.placeId });
    if (check.fields.words === "missing") found.words = messages.wordsMissing;
    if (check.fields.words === "too_long") found.words = messages.wordsTooLong(check.remove);
    if (!who && !draft.placeId) found.placeId = messages.placeMissing;
    if (who) {
      const nameProblem = checkWithWhom(draft.withWhom);
      if (nameProblem === "missing") found.withWhom = "Write who has it.";
      if (nameProblem === "too_long") found.withWhom = "Use 60 characters or fewer.";
    }
    if (Object.keys(found).length > 0) {
      setFields(found);
      return;
    }
    const id = newId.current ?? uuidv7();
    newId.current = id;
    setSaving(true);
    setProblem(null);
    const answer = await projectChanges.addStep({
      projectId: project.id,
      id,
      ...sendableStep(draft),
    });
    setSaving(false);
    if (answer.ok) {
      newId.current = null;
      stepDrafts.clear(`question:${project.id}`);
      onNotice({
        text: who
          ? `Handed over: ${draft.withWhom.trim()} has the next step in ${project.name}.`
          : `The next step is in ${project.name}.`,
        id: project.id,
        kind: "project",
      });
      onDone();
      return;
    }
    if (answer.code === "invalid") {
      setFields({
        ...(answer.fields?.["words"] === "missing" ? { words: messages.wordsMissing } : {}),
        ...(answer.fields?.["words"] === "too_long" ? { words: "Shorten the next step." } : {}),
        ...(answer.fields?.["placeId"] ? { placeId: messages.placeMissing } : {}),
        ...(answer.fields?.["withWhom"] === "missing" ? { withWhom: "Write who has it." } : {}),
        ...(answer.fields?.["withWhom"] === "too_long"
          ? { withWhom: "Use 60 characters or fewer." }
          : {}),
      });
      return;
    }
    if (answer.code === "place_not_found") {
      setFields({ placeId: "That place is no longer there." });
      void places.refetch();
      return;
    }
    if (answer.code === "project_not_active" || answer.code === "not_found") {
      onNotice({ text: answeredElsewhere });
      onDone();
      return;
    }
    setProblem("Not saved. What you typed is still here.");
  }

  async function finish(tasks?: "finish" | "keep") {
    if (finishing) return;
    setFinishing(true);
    setFinishProblem(null);
    const answer = await projectChanges.move({
      id: project.id,
      from: "active",
      to: "finished",
      ...(tasks ? { tasks } : {}),
    });
    setFinishing(false);
    if (answer.ok) {
      setChoice(null);
      onNotice({ text: `${project.name} is finished.`, id: project.id, kind: "project" });
      onDone();
      return;
    }
    if (answer.code === "choose" && answer.counts) {
      setChoice({ counts: answer.counts, chosen: null });
      return;
    }
    if (answer.code === "changed" || answer.code === "not_found") {
      onNotice({ text: answeredElsewhere });
      onDone();
      return;
    }
    setFinishProblem("Not saved. Nothing changed.");
  }

  return (
    <section className="reset-question" aria-label={`What's next for ${project.name}?`}>
      <h3 ref={heading} tabIndex={-1}>
        {`What's next for ${project.name}?`}
      </h3>
      <StepForm
        words={draft.words}
        placeId={draft.placeId}
        places={places.data ?? []}
        problems={fields}
        saving={saving}
        problem={problem}
        who={{
          mode: draft.who,
          withWhom: draft.withWhom,
          onMode: (mode) => stepDrafts.setWho(`question:${project.id}`, mode),
          onWithWhom: (value) => stepDrafts.setWithWhom(`question:${project.id}`, value),
        }}
        onWords={(value) => {
          stepDrafts.setWords(`question:${project.id}`, value);
          setFields((now) => ({ ...now, words: undefined }));
        }}
        onPlace={(value) => {
          stepDrafts.setPlace(`question:${project.id}`, value);
          setFields((now) => ({ ...now, placeId: undefined }));
        }}
        onSubmit={() => void add()}
        onRetry={() => void add()}
      />
      <div className="reset-step-actions">
        <Button type="button" disabled={finishing || saving} onClick={() => void finish()}>
          Project finished
        </Button>
        <Button type="button" variant="quiet" disabled={finishing || saving} onClick={onDone}>
          Not now
        </Button>
      </div>
      {finishProblem && !choice ? (
        <div className="reset-problem" role="alert">
          <p>{finishProblem}</p>
          <Button type="button" onClick={() => void finish()}>
            Try again
          </Button>
        </div>
      ) : null}
      {choice ? (
        <ChoiceDialog
          open
          title="Finish this project?"
          question={finishQuestion(choice.counts.tasks)}
          answers={[
            { value: "finish", label: "Mark them all done" },
            { value: "keep", label: "Keep them without a project" },
          ]}
          busy={finishing}
          problem={finishProblem}
          onChoose={(value) => {
            const tasks = value === "keep" ? "keep" : "finish";
            setChoice({ ...choice, chosen: tasks });
            void finish(tasks);
          }}
          onRetry={() => {
            if (choice.chosen) void finish(choice.chosen);
          }}
          onCancel={() => {
            setChoice(null);
            setFinishProblem(null);
          }}
        />
      ) : null}
    </section>
  );
}
