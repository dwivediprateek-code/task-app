import type { RefObject } from "react";
import "./field.css";

/** The value that opens the project name field on the sort card. */
export const newProjectValue = "__new";

/**
 * AC-004.11 and AC-004.4: one native picker for a task's project and for the sort card.
 * None is always there, and a task's own project is listed even when it is no longer active.
 */
export function ProjectSelect({
  id = "task-project",
  label = "Project",
  projects,
  value,
  current,
  onChange,
  error,
  allowNew = false,
  selectRef,
  needsConnection = false,
}: {
  id?: string;
  label?: string;
  projects: readonly { id: string; name: string }[];
  value: string | null;
  /** The task's project, so a Later or finished one is still listed. */
  current?: { id: string; name: string } | null;
  onChange: (value: string | null) => void;
  error?: string | undefined;
  allowNew?: boolean;
  selectRef?: RefObject<HTMLSelectElement | null>;
  needsConnection?: boolean;
}) {
  const missing =
    current && !projects.some((project) => project.id === current.id) ? current : null;

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        ref={selectRef}
        className="field-input"
        value={value ?? ""}
        aria-disabled={needsConnection || undefined}
        aria-describedby={needsConnection ? "offline-line" : error ? `${id}-error` : undefined}
        onMouseDown={(event) => {
          if (needsConnection) {
            event.preventDefault();
            document.getElementById("offline-line")?.focus();
          }
        }}
        onKeyDown={(event) => {
          if (!needsConnection) return;
          if (["ArrowDown", "ArrowUp", " ", "Enter"].includes(event.key)) {
            event.preventDefault();
            document.getElementById("offline-line")?.focus();
          }
        }}
        onChange={(event) => {
          if (!needsConnection) onChange(event.target.value === "" ? null : event.target.value);
        }}
        aria-invalid={error ? true : undefined}
      >
        <option value="">None</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
        {missing ? <option value={missing.id}>{missing.name}</option> : null}
        {allowNew ? <option value={newProjectValue}>New project…</option> : null}
      </select>
      {error ? (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
