import { isId } from "../../../shared/ids.ts";
import type { ProjectState } from "../../../shared/projects.ts";
import type { ProjectRow } from "../../db/tables.ts";

/** A project ID is a UUIDv7, made on the device (ADR 0004). */
export function isProjectId(value: unknown): value is string {
  return isId(value);
}

/** What every answer about one project says, and nothing a person typed beyond its own words. */
export type ProjectView = {
  id: string;
  name: string;
  doneWhen: string;
  state: ProjectState;
  lastChangeId: string;
};

export function projectViewOf(project: ProjectRow): ProjectView {
  return {
    id: project.id,
    name: project.name,
    doneWhen: project.done_when,
    state: project.state,
    lastChangeId: project.last_change_id,
  };
}
