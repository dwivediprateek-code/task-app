import { useEffect, useRef, useState } from "react";
import { uuidv7 } from "uuidv7";
import { messages } from "../../../shared/messages.ts";
import { finishQuestion } from "../../../shared/projects.ts";
import { checkCard } from "../../../shared/sort-card.ts";
import { checkWithWhom } from "../../../shared/with-whom.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { mayHaveSaved } from "../../data/request.ts";
import { resetChanges } from "../../data/reset-changes.ts";
import type { ResetView, StuckProject } from "../../data/resets.ts";
import { sendableStep, stepDrafts, useStepDraft } from "../../data/step-drafts.ts";
import { usePlaces } from "../../data/use-places.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { StepForm, type StepProblems } from "../../ui/step-form.tsx";
import { answeredElsewhere, type ResetNotice } from "./notice.ts";
import "./reset.css";

/**
 * AC-006.5: give every stuck project a next step, hand it over, move it to Later or finish it.
 * A project skipped here is remembered only while this step is open.
 */
export function ResetStepThree({
  accountId,
  view,
  reload,
  onNotice,
}: {
  accountId: string;
  view: ResetView;
  reload: () => void;
  onNotice: (notice: ResetNotice) => void;
}) {
  const reset = view.reset;
  const projects = reset?.projects ?? [];
  const places = usePlaces(accountId);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [fields, setFields] = useState<StepProblems>({});
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A failed move has its own Try again, because the form's adds a step.
  const [failedMove, setFailedMove] = useState<{
    target: StuckProject;
    to: "later" | "finished";
  } | null>(null);
  const [asking, setChoice] = useState<{
    target: StuckProject;
    counts: { tasks: number; done: number };
    chosen: "finish" | "keep" | null;
  } | null>(null);
  const [choiceProblem, setChoiceProblem] = useState<string | null>(null);
  const newId = useRef<{ projectId: string; id: string } | null>(null);
  const clearing = useRef(false);
  const retriedNotClear = useRef(false);
  const [clearProblem, setClearProblem] = useState(false);

  // The project in front stays there until it's answered or skipped, whatever else becomes stuck.
  const [front, setFront] = useState<string | null>(null);
  const open = projects.filter((one) => !skipped.has(one.id));
  const project = open.find((one) => one.id === front) ?? open[0] ?? null;
  // Anything open about a project goes when that project does, however it went.
  const choice = projects.some((one) => one.id === asking?.target.id) ? asking : null;
  const projectKey = project?.id ?? null;
  const projectIds = projects.map((one) => one.id).join(" ");
  const heading = useRef<HTMLHeadingElement>(null);
  const shownProject = useRef<string | null>(null);
  const answeredProject = useRef<string | null>(null);

  // AC-006.13: the project in front stopped being stuck without an answer from here.
  useEffect(() => {
    const before = shownProject.current;
    shownProject.current = projectKey;
    setFront(projectKey);
    if (before === null || before === projectKey) return;
    setFields({});
    setProblem(null);
    setFailedMove(null);
    setChoiceProblem(null);
    if (before === answeredProject.current || projectIds.split(" ").includes(before)) return;
    onNotice({ text: answeredElsewhere });
  }, [projectKey, projectIds, onNotice]);

  // Focus goes to the heading of each new project, never to a button that does something.
  useEffect(() => {
    if (projectKey !== null) heading.current?.focus();
  }, [projectKey]);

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

  function elsewhere(projectId: string) {
    answeredProject.current = projectId;
    onNotice({ text: answeredElsewhere });
    reload();
  }

  async function addStep() {
    if (!project || saving || moving) return;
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

    answeredProject.current = project.id;
    const id = newId.current?.projectId === project.id ? newId.current.id : uuidv7();
    newId.current = { projectId: project.id, id };
    setSaving(true);
    setProblem(null);
    setFailedMove(null);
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
      onNotice({
        text: someone
          ? `Handed over: ${draft.withWhom.trim()} has the next step in ${project.name}.`
          : `The next step is in ${project.name}.`,
        id: project.id,
        kind: "project",
      });
      return;
    }
    // A lost answer may have been saved, so only a refusal makes the project unanswered again.
    if (!mayHaveSaved(answer)) answeredProject.current = null;
    if (answer.code === "invalid") {
      setFields(wordsForFields(answer.fields as Record<string, string> | undefined));
      return;
    }
    if (answer.code === "place_not_found") {
      setFields({ placeId: "That place is no longer there." });
      void places.refetch();
      return;
    }
    if (answer.code === "project_not_active" || answer.code === "not_found") {
      elsewhere(project.id);
      return;
    }
    setProblem("Not saved. What you typed is still here.");
  }

  async function moveTo(target: StuckProject, to: "later" | "finished", tasks?: "finish" | "keep") {
    if (moving || saving) return;
    answeredProject.current = target.id;
    setMoving(true);
    setProblem(null);
    setFailedMove(null);
    setChoiceProblem(null);
    const answer = await projectChanges.move({
      id: target.id,
      from: "active",
      to,
      ...(tasks ? { tasks } : {}),
    });
    setMoving(false);
    if (answer.ok) {
      setChoice(null);
      onNotice({
        text: to === "later" ? `${target.name} is in Later.` : `${target.name} is finished.`,
        id: target.id,
        kind: "project",
      });
      return;
    }
    if (!mayHaveSaved(answer)) answeredProject.current = null;
    if (answer.code === "choose" && answer.counts) {
      setChoice({ target, counts: answer.counts, chosen: null });
      return;
    }
    if (answer.code === "changed" || answer.code === "not_found") {
      setChoice(null);
      elsewhere(target.id);
      return;
    }
    if (choice) setChoiceProblem("Not saved. Nothing changed.");
    else setFailedMove({ target, to });
  }

  function skipProject() {
    if (!project) return;
    setSkipped((now) => new Set(now).add(project.id));
    setFields({});
    setProblem(null);
  }

  return (
    <div className="reset-step-body">
      {project === null && projects.length === 0 ? (
        <p className="reset-hint">Every project has a next step.</p>
      ) : project === null ? (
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
          <h3 ref={heading} tabIndex={-1}>
            {project.name}
          </h3>
          {project.doneWhen ? <p className="reset-hint">Done when {project.doneWhen}</p> : null}

          <StepForm
            words={draft.words}
            placeId={draft.placeId}
            places={places.data ?? []}
            problems={fields}
            saving={saving || moving}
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
            <Button
              type="button"
              variant="quiet"
              aria-label={`Skip this project, ${project.name}`}
              disabled={moving || saving}
              onClick={skipProject}
            >
              Skip this project
            </Button>
            <Button
              type="button"
              variant="quiet"
              aria-label={`Move to Later, ${project.name}`}
              disabled={moving || saving}
              onClick={() => void moveTo(project, "later")}
            >
              Move to Later
            </Button>
            <Button
              type="button"
              variant="quiet"
              aria-label={`Finish it, ${project.name}`}
              disabled={moving || saving}
              onClick={() => void moveTo(project, "finished")}
            >
              Finish it
            </Button>
          </div>

          {failedMove?.target.id === project.id ? (
            <div className="reset-problem" role="alert">
              <p>Not saved. Nothing changed.</p>
              <Button
                type="button"
                disabled={moving || saving}
                onClick={() => void moveTo(failedMove.target, failedMove.to)}
              >
                Try again
              </Button>
            </div>
          ) : null}
        </>
      )}

      {choice ? (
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
            void moveTo(choice.target, "finished", tasks);
          }}
          onRetry={() => {
            if (choice.chosen) void moveTo(choice.target, "finished", choice.chosen);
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
