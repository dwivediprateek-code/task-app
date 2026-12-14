import { useEffect, useRef, useState } from "react";
import { uuidv7 } from "uuidv7";
import { messages } from "../../../shared/messages.ts";
import { finishQuestion } from "../../../shared/projects.ts";
import { checkCard } from "../../../shared/sort-card.ts";
import { checkWithWhom } from "../../../shared/with-whom.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetView } from "../../data/resets.ts";
import { sendableStep, stepDrafts, useStepDraft } from "../../data/step-drafts.ts";
import { usePlaces } from "../../data/use-places.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { StepForm, type StepProblems } from "../../ui/step-form.tsx";
import "./reset.css";

/**
 * AC-006.5: give every stuck project a next step, hand it over, move it to Later or finish it.
 * A project skipped here is remembered only while this step is open.
 */
export function ResetStepThree({
  accountId,
  view,
  reload,
  onAnswered,
}: {
  accountId: string;
  view: ResetView;
  reload: () => void;
  onAnswered: (notice: { text: string; id: string; kind: "task" | "project" }) => void;
}) {
  const reset = view.reset;
  const projects = reset?.projects ?? [];
  const places = usePlaces(accountId);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [fields, setFields] = useState<StepProblems>({});
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [choice, setChoice] = useState<{
    projectId: string;
    counts: { tasks: number; done: number };
    chosen: "finish" | "keep" | null;
  } | null>(null);
  const [choiceProblem, setChoiceProblem] = useState<string | null>(null);
  const newId = useRef<{ projectId: string; id: string } | null>(null);
  const clearing = useRef(false);
  const retriedNotClear = useRef(false);
  const [clearProblem, setClearProblem] = useState(false);

  const project = projects.find((one) => !skipped.has(one.id)) ?? null;
  const draft = useStepDraft(project?.id ?? "reset-step-three");
  const someone = draft.who === "someone";

  // AC-006.2: when the last stuck project has its next step, the screen tells the server.
  useEffect(() => {
    if (reset?.left !== 0 || project !== null || clearing.current || clearProblem) return;
    if (saving || moving || choice !== null) return;
    clearing.current = true;
    void resetChanges
      .clear({ id: reset.id, step: 3, result: "clear" })
      .then((answer) => {
        if (answer.ok) return;
        if (answer.code === "not_clear" && !retriedNotClear.current) {
          retriedNotClear.current = true;
          reload();
          return;
        }
        if (answer.code === "ran_out" || answer.code === "ended") {
          reload();
          return;
        }
        setClearProblem(true);
      })
      .finally(() => {
        clearing.current = false;
      });
  }, [reset, project, saving, moving, choice, clearProblem, reload]);

  if (!reset) return null;

  function wordsForFields(problemFields: Record<string, string> | undefined): StepProblems {
    return {
      ...(problemFields?.["words"] === "missing" ? { words: messages.wordsMissing } : {}),
      ...(problemFields?.["words"] === "too_long" ? { words: "Shorten the next step." } : {}),
      ...(problemFields?.["placeId"] ? { placeId: messages.placeMissing } : {}),
      ...(problemFields?.["withWhom"] === "missing" ? { withWhom: "Write who has it." } : {}),
      ...(problemFields?.["withWhom"] === "too_long"
        ? { withWhom: "Use 60 characters or fewer." }
        : {}),
      ...(problemFields?.["withWhom"] === "both"
        ? { withWhom: "A step has a place or a name." }
        : {}),
    };
  }

  async function addStep() {
    if (!project || saving) return;
    const found: StepProblems = {};
    const check = checkCard({
      words: draft.words,
      placeId: someone ? "someone" : draft.placeId,
    });
    if (check.fields.words === "missing") found.words = messages.wordsMissing;
    if (check.fields.words === "too_long") found.words = messages.wordsTooLong(check.remove);
    if (!someone && !draft.placeId) found.placeId = messages.placeMissing;
    if (someone) {
      const nameProblem = checkWithWhom(draft.withWhom);
      if (nameProblem === "missing") found.withWhom = "Write who has it.";
      if (nameProblem === "too_long") found.withWhom = "Use 60 characters or fewer.";
    }
    if (Object.keys(found).length > 0) {
      setFields(found);
      return;
    }

    const id = newId.current?.projectId === project.id ? newId.current.id : uuidv7();
    newId.current = { projectId: project.id, id };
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
      setFields({});
      stepDrafts.clear(project.id);
      onAnswered({
        text: someone
          ? `Handed over: ${draft.withWhom.trim()} has the next step in ${project.name}.`
          : `The next step is in ${project.name}.`,
        id: project.id,
        kind: "project",
      });
      return;
    }
    if (answer.code === "invalid") {
      setFields(wordsForFields(answer.fields as Record<string, string> | undefined));
      return;
    }
    if (answer.code === "place_not_found") {
      setFields({ placeId: "That place is no longer there." });
      void places.refetch();
      return;
    }
    if (answer.code === "project_not_active") {
      setProblem("That project isn't active any more.");
      return;
    }
    if (answer.code === "not_found") {
      setProblem("That project is gone.");
      return;
    }
    setProblem("Not saved. What you typed is still here.");
  }

  async function moveTo(to: "later" | "finished", tasks?: "finish" | "keep") {
    if (!project || moving) return;
    setMoving(true);
    setProblem(null);
    setChoiceProblem(null);
    const answer = await projectChanges.move({
      id: project.id,
      from: "active",
      to,
      ...(tasks ? { tasks } : {}),
    });
    setMoving(false);
    if (answer.ok) {
      setChoice(null);
      onAnswered({
        text: to === "later" ? `${project.name} is in Later.` : `${project.name} is finished.`,
        id: project.id,
        kind: "project",
      });
      return;
    }
    if (answer.code === "choose" && answer.counts) {
      setChoice({ projectId: project.id, counts: answer.counts, chosen: null });
      return;
    }
    if (answer.code === "changed" || answer.code === "not_found") {
      setProblem("That project changed somewhere else.");
      return;
    }
    if (choice) setChoiceProblem("Not saved. Nothing changed.");
    else setProblem("Not saved. Nothing changed.");
  }

  function skipProject() {
    if (!project) return;
    setSkipped((now) => new Set(now).add(project.id));
    setFields({});
    setProblem(null);
  }

  const asked = choice ? (projects.find((one) => one.id === choice.projectId) ?? null) : null;

  return (
    <div className="reset-step-body">
      {project === null ? (
        <div className="reset-step-body">
          <h3>
            {projects.length === 1
              ? "1 project is still stuck."
              : `${projects.length} projects are still stuck.`}
          </h3>
          <p className="reset-hint">You skipped them. Go back, or skip this step.</p>
          <div className="reset-actions">
            <Button type="button" onClick={() => setSkipped(new Set())}>
              {projects.length === 1 ? "Go back to it" : "Go back to them"}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <h3>{project.name}</h3>
          {project.doneWhen ? <p className="reset-hint">Done when {project.doneWhen}</p> : null}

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
              onMode: (mode) => stepDrafts.setWho(project.id, mode),
              onWithWhom: (value) => stepDrafts.setWithWhom(project.id, value),
            }}
            onWords={(value) => {
              stepDrafts.setWords(project.id, value);
              setFields((now) => ({ ...now, words: undefined }));
            }}
            onPlace={(value) => {
              stepDrafts.setPlace(project.id, value);
              setFields((now) => ({ ...now, placeId: undefined }));
            }}
            onSubmit={() => void addStep()}
            onRetry={() => void addStep()}
          />

          <div className="reset-step-actions">
            <Button type="button" variant="quiet" disabled={moving || saving} onClick={skipProject}>
              Skip this project
            </Button>
            <Button
              type="button"
              variant="quiet"
              disabled={moving || saving}
              onClick={() => void moveTo("later")}
            >
              Move to Later
            </Button>
            <Button
              type="button"
              variant="quiet"
              disabled={moving || saving}
              onClick={() => void moveTo("finished")}
            >
              Finish it
            </Button>
          </div>
        </>
      )}

      {choice && asked ? (
        <ChoiceDialog
          open
          title="Finish this project?"
          question={finishQuestion(choice.counts.tasks)}
          answers={[
            { value: "finish", label: "Mark them all done" },
            { value: "keep", label: "Keep them without a project" },
          ]}
          busy={moving}
          problem={choiceProblem}
          onChoose={(value) => {
            const tasks = value as "finish" | "keep";
            setChoice({ ...choice, chosen: tasks });
            void moveTo("finished", tasks);
          }}
          onRetry={() => {
            if (choice.chosen) void moveTo("finished", choice.chosen);
          }}
          onCancel={() => {
            setChoice(null);
            setChoiceProblem(null);
          }}
        />
      ) : null}

      {clearProblem ? (
        <div className="reset-problem" role="alert">
          <p>Not saved. Nothing has changed.</p>
          <Button
            type="button"
            onClick={() => {
              retriedNotClear.current = false;
              setClearProblem(false);
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
