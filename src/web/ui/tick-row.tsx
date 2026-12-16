import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "./button.tsx";
import "./tick-row.css";

/** Just what a row needs, so this basic piece knows nothing about the data layer. */
export type TickRowTask = { id: string; words: string };
export type TickRowEntry = {
  status: "saving" | "ticked" | "not-saved" | "undoing";
  retry: "finish" | "undo";
};

/**
 * AC-002.9 and AC-004.3: one Ready row, shared by Ready and a project's page, so a tick looks
 * and behaves the same in both. What the tick means is the screen's business.
 */
export function TickRow({
  task,
  done,
  entry,
  to = `/tasks/${task.id}`,
  linkState,
  under,
  onTick,
  onUndo,
  onRetry,
  onFocus,
  onHold,
  dataName = "ready-task",
  needsConnection = false,
}: {
  task: TickRowTask;
  done: boolean;
  entry: TickRowEntry | undefined;
  to?: string;
  /** Kept when the task page opens, so Close can come back here. */
  linkState?: unknown;
  /** Something shown under the words, such as the task's project. */
  under?: ReactNode;
  onTick: () => void;
  onUndo: () => void;
  onRetry: () => void;
  onFocus?: () => void;
  onHold?: (held: boolean, kind: "focus" | "pointer") => void;
  dataName?: string;
  /** AC-010.6: offline, ticking stays focusable, says unavailable and points at the line. */
  needsConnection?: boolean;
}) {
  return (
    <li
      className={`ready-task${done ? " ready-task-done" : ""}`}
      {...{ [`data-${dataName}`]: task.id }}
    >
      <label className="ready-task-label">
        <input
          className="ready-tick"
          type="checkbox"
          checked={done}
          readOnly={needsConnection}
          aria-disabled={needsConnection || undefined}
          aria-describedby={needsConnection ? "offline-line" : undefined}
          onClick={(event) => {
            if (needsConnection) {
              event.preventDefault();
              document.getElementById("offline-line")?.focus();
            }
          }}
          onChange={() => {
            if (needsConnection) return;
            if (done) onUndo();
            else if (entry) onRetry();
            else onTick();
          }}
          onFocus={onFocus}
          aria-label={`${done ? "Undo" : "Tick"} ${task.words}`}
        />
        <div className="ready-row-text">
          <Link className="ready-words" to={to} state={linkState}>
            {task.words}
          </Link>
          {under}
        </div>
      </label>
      {entry ? (
        <div className="ready-tick-state">
          {entry.status === "not-saved" ? (
            <>
              <span className="ready-not-saved" role="alert">
                Not saved
              </span>
              <Button type="button" variant="quiet" onClick={onRetry}>
                Try again
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="quiet"
              className="ready-undo"
              needsConnection={needsConnection}
              onFocus={() => onHold?.(true, "focus")}
              onBlur={() => onHold?.(false, "focus")}
              onPointerEnter={() => onHold?.(true, "pointer")}
              onPointerLeave={() => onHold?.(false, "pointer")}
              onClick={onUndo}
            >
              Undo
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}
