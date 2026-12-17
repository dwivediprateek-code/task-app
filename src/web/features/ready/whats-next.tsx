import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { uuidv7 } from "uuidv7";
import { messages } from "../../../shared/messages.ts";
import { finishQuestion } from "../../../shared/projects.ts";
import { checkCard } from "../../../shared/sort-card.ts";
import { useConnection } from "../../data/connection.ts";
import { projectChanges } from "../../data/project-changes.ts";
import { useProjects } from "../../data/use-projects.ts";
import { useWhatsNext, whatsNext } from "../../data/whats-next.ts";
import { Button } from "../../ui/button.tsx";
import { ChoiceDialog } from "../../ui/choice-dialog.tsx";
import { isTyping } from "../../ui/is-typing.ts";
import type { PlaceOption } from "../../ui/place-buttons.tsx";
import { StepForm, type StepProblems } from "../../ui/step-form.tsx";
import "./whats-next.css";

/**
 * AC-011.4: how tall the question may be and still fit between what is above it, such as the
 * reset line, and the bottom of the screen. Measured as the page is before it scrolls.
 */
function useRoomBelow(box: RefObject<HTMLElement | null>, shown: boolean): void {
  useLayoutEffect(() => {
    const panel = box.current;
    const area = panel?.parentElement;
    if (!shown || !panel || !area) return;
    function measure() {
      if (!panel || !area) return;
      const style = getComputedStyle(panel);
      const top = area.getBoundingClientRect().top + window.scrollY;
      const around = Number.parseFloat(style.marginTop) + (Number.parseFloat(style.bottom) || 0);
      const room = document.documentElement.clientHeight - top - around;
      panel.style.setProperty("--whats-next-room", `${Math.floor(room)}px`);
    }
    measure();
    // Whatever is above can come, go or wrap: the reset line loads late and can be dismissed.
    // Measured a frame later, because a new height for the question resizes what is observed.
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const watcher = new ResizeObserver(later);
    if (area.parentElement) watcher.observe(area.parentElement);
    const header = area.closest(".app")?.querySelector(".app-top");
    if (header) watcher.observe(header);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [box, shown]);
}

function inside(box: RefObject<HTMLElement | null>, active: Element | null): boolean {
  return !!box.current && !!active && box.current.contains(active);
}

/**
 * AC-004.6: "What's next for (project)?" It never takes focus, never covers what someone is
 * typing, and ignores presses for its first half second because it can slide over a task.
 */
export function WhatsNext({
  accountId,
  places,
  onPlacesGone,
  announce,
}: {
  accountId: string;
  places: readonly PlaceOption[];
  onPlacesGone: () => void;
  announce: (text: string) => void;
}) {
  const snapshot = useWhatsNext();
  const online = useConnection().online;
  const projects = useProjects(accountId);
  const project = snapshot.queue[0] ?? null;
  const projectId = project?.id ?? null;
  const box = useRef<HTMLElement | null>(null);
  const newId = useRef<string | null>(null);
  const announced = useRef<string | null>(null);
  const [words, setWords] = useState("");
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [problems, setProblems] = useState<StepProblems>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveProblem, setMoveProblem] = useState<string | null>(null);
  const [moveRetry, setMoveRetry] = useState<{ tasks?: "finish" | "keep" } | null>(null);
  const [choiceAsk, setChoiceAsk] = useState<{ tasks: number; done: number } | null>(null);
  const [choiceRetry, setChoiceRetry] = useState<"finish" | "keep" | null>(null);
  const [choiceProblem, setChoiceProblem] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [armed, setArmed] = useState(false);

  useRoomBelow(box, projectId !== null && !blocked);

  // AC-004.6: the project list is the truth about whether the project is still stuck.
  useEffect(() => {
    whatsNext.reconcile(projects.data);
  }, [projects.data]);

  // AC-004.6: a fresh question starts empty; a second card's name never leaks into it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the project's ID is the trigger, not a value the effect reads.
  useEffect(() => {
    setWords("");
    setPlaceId(null);
    setProblems({});
    setProblem(null);
    setMoveProblem(null);
    setMoveRetry(null);
    setChoiceAsk(null);
    setChoiceRetry(null);
    setChoiceProblem(null);
    newId.current = null;
  }, [projectId]);

  // AC-004.6: wait while someone types elsewhere or a dialog is open. Inside this panel is fine.
  useEffect(() => {
    function check() {
      const active = document.activeElement;
      const dialog = document.querySelector("dialog[open]") !== null;
      setBlocked(!inside(box, active) && (isTyping(active) || dialog));
    }
    check();
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    const watcher = new MutationObserver(check);
    watcher.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
    return () => {
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", check);
      watcher.disconnect();
    };
  }, []);

  // AC-004.6: it can slide over a task, so it ignores presses until it has been there a moment.
  useEffect(() => {
    setArmed(false);
    if (!projectId || blocked) return;
    const timer = setTimeout(() => setArmed(true), 500);
    return () => clearTimeout(timer);
  }, [projectId, blocked]);

  // AC-004.6: announced through Ready's one status line, once for each question.
  useEffect(() => {
    if (!project) {
      announced.current = null;
      return;
    }
    if (blocked || announced.current === project.id) return;
    announced.current = project.id;
    announce(`What's next for ${project.name}?`);
  }, [project, blocked, announce]);

  async function add() {
    if (!project || saving) return;

    const check = checkCard({ words, placeId });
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
      projectId: project.id,
      id,
      words,
      placeId: placeId as string,
    });
    setSaving(false);

    if (answer.ok) {
      newId.current = null;
      setProblems({});
      whatsNext.answer(project.id);
      announce(`Added to ${project.name}.`);
      return;
    }
    if (answer.code === "invalid" && answer.fields) {
      setProblems({
        ...(answer.fields["words"] === "missing" ? { words: messages.wordsMissing } : {}),
        ...(answer.fields["words"] === "too_long" ? { words: "Shorten the step." } : {}),
        ...(answer.fields["placeId"] ? { placeId: messages.placeMissing } : {}),
      });
      return;
    }
    if (answer.code === "place_not_found") {
      setProblems({ placeId: "That place is no longer there." });
      onPlacesGone();
      return;
    }
    if (answer.code === "project_not_active" || answer.code === "not_found") {
      whatsNext.answer(project.id);
      announce(
        answer.code === "not_found" ? "That project is gone." : "That project isn't active.",
      );
      void projects.refetch();
      return;
    }
    setProblem("Not saved. Your step is still here.");
  }

  async function finish(tasks?: "finish" | "keep") {
    if (!project || moveBusy) return;
    setMoveBusy(true);
    setMoveProblem(null);
    setChoiceProblem(null);
    const answer = await projectChanges.move({
      id: project.id,
      from: "active",
      to: "finished",
      ...(tasks ? { tasks } : {}),
    });
    setMoveBusy(false);

    if (answer.ok) {
      setChoiceAsk(null);
      setChoiceRetry(null);
      whatsNext.answer(project.id);
      announce("Project finished.");
      return;
    }
    if (answer.code === "choose" && answer.counts) {
      setChoiceAsk(answer.counts);
      return;
    }
    if (answer.code === "changed" || answer.code === "not_found") {
      setChoiceAsk(null);
      setChoiceRetry(null);
      whatsNext.answer(project.id);
      announce(
        answer.code === "not_found"
          ? "That project is gone."
          : "This project changed somewhere else.",
      );
      void projects.refetch();
      return;
    }
    if (choiceAsk) {
      setChoiceProblem("Not saved. Nothing changed.");
      return;
    }
    setMoveRetry(tasks ? { tasks } : {});
    setMoveProblem("Not saved. Nothing changed.");
  }

  return (
    <>
      {project ? (
        <section
          ref={box}
          className="whats-next"
          aria-label={`What's next for ${project.name}?`}
          hidden={blocked}
          data-armed={armed ? "true" : "false"}
        >
          {/* A label rather than aria-labelledby: Firefox's screen-reader tree crashes on the IDREF. */}
          <h2>{`What's next for ${project.name}?`}</h2>
          <StepForm
            words={words}
            placeId={placeId}
            places={places}
            problems={problems}
            saving={saving}
            problem={problem}
            onWords={(value) => {
              setWords(value);
              setProblems((now) => ({ ...now, words: undefined }));
            }}
            onPlace={(value) => {
              setPlaceId(value);
              setProblems((now) => ({ ...now, placeId: undefined }));
            }}
            onSubmit={() => void add()}
            onRetry={() => void add()}
            needsConnection={!online}
          />
          <div className="whats-next-answers">
            <Button
              type="button"
              disabled={moveBusy}
              needsConnection={!online}
              onClick={() => void finish()}
            >
              Project finished
            </Button>
            <Button
              type="button"
              variant="quiet"
              disabled={moveBusy}
              onClick={() => {
                whatsNext.answer(project.id);
                announce("Not now.");
              }}
            >
              Not now
            </Button>
          </div>
          {moveProblem ? (
            <div className="whats-next-problem" role="alert">
              <p>{moveProblem}</p>
              <Button
                type="button"
                variant="quiet"
                disabled={moveBusy}
                onClick={() => void finish(moveRetry?.tasks)}
              >
                Try again
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
      <ChoiceDialog
        open={choiceAsk !== null}
        title="Finish this project?"
        question={choiceAsk ? finishQuestion(choiceAsk.tasks) : ""}
        answers={[
          { value: "finish", label: "Mark them all done" },
          { value: "keep", label: "Keep them without a project" },
        ]}
        busy={moveBusy}
        problem={choiceProblem}
        needsConnection={!online}
        onChoose={(value) => {
          const tasks = value === "keep" ? "keep" : "finish";
          setChoiceRetry(tasks);
          void finish(tasks);
        }}
        onRetry={() => {
          if (choiceRetry) void finish(choiceRetry);
        }}
        onCancel={() => {
          setChoiceAsk(null);
          setChoiceRetry(null);
          setChoiceProblem(null);
        }}
      />
    </>
  );
}
