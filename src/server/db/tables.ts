/**
 * The tables as Kysely sees them. Columns arrive with the feature that uses them.
 * Sign-in uses `AccountsTables`; product work uses `ProductTables`.
 */
import type { GeneratedAlways } from "kysely";
import type { ProjectState } from "../../shared/projects.ts";

export type AccountRow = {
  id: string;
  email: string;
  email_key: string;
  password_hash: string;
  time_zone: string;
  created_at: Date;
  updated_at: Date;
};

export type SessionRow = {
  id: string;
  account_id: string;
  /** Only the SHA-256 of the token, never the token itself. */
  token_hash: Buffer;
  last_used_at: Date;
  created_at: Date;
};

export type PlaceRow = {
  id: string;
  account_id: string;
  name: string;
  colour: string;
  position: number;
  is_anywhere: boolean;
  created_at: Date;
  updated_at: Date;
};

export type TaskState = "unsorted" | "ready" | "with_others" | "later" | "done" | "trashed";

export type ProjectRow = {
  id: string;
  account_id: string;
  name: string;
  done_when: string;
  state: ProjectState;
  /** Only a trashed project has both: the state to restore and the moment it was trashed (0005). */
  state_before_trash: Exclude<ProjectState, "trashed"> | null;
  finished_at: Date | null;
  trashed_at: Date | null;
  /** The change that last touched this project, so a retry and another device are told apart. */
  last_change_id: string;
  /** When the reset last showed it in Later, or asked to keep it (0007). */
  last_looked_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type TaskRow = {
  id: string;
  account_id: string;
  words: string;
  note: string;
  state: TaskState;
  /** A Ready task always has a place; a loose end never does (0003). */
  place_id: string | null;
  ready_since: Date | null;
  done_at: Date | null;
  /** The change that last touched this task, so a retry and another device are told apart. */
  last_change_id: string | null;
  /** The words and note as they were before sorting, so undo puts them back exactly. */
  words_before_sort: string | null;
  note_before_sort: string | null;
  /** Who has it, and the plain day it was handed over (0004). */
  with_whom: string | null;
  handed_over_on: string | null;
  /** Only a trashed task has both: the state to restore and the moment it was trashed (0004). */
  state_before_trash: TaskState | null;
  trashed_at: Date | null;
  /** The project it belongs to, if any (0005). Deleting the project only clears this. */
  project_id: string | null;
  /** True when Trash took it along with its project, so restoring the project brings it back (0005). */
  trashed_with_project: boolean;
  /** Plain days, in the account's time zone, with no time and no time zone (0006). */
  due_on: string | null;
  bring_back_on: string | null;
  /** When the reset last showed it in Later, or asked to keep it (0007). */
  last_looked_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

/** One reset's progress, and the week it counted for (0007). */
export type ResetRow = {
  id: string;
  account_id: string;
  started_at: Date;
  /** Always five, in step order: the current step is the first `to_do`. */
  results: string[];
  finished_at: Date | null;
  week_starts_on: string | null;
};

/** Something step 4 or 5 fixed the list to, and whether it's been answered (0007). */
export type ResetItemRow = {
  account_id: string;
  reset_id: string;
  step: number;
  position: number;
  task_id: string | null;
  project_id: string | null;
  answered_at: Date | null;
};

/** The first week an account sorted in, and the week it last dismissed the reminder (0007). */
export type ResetSettingRow = {
  account_id: string;
  first_week_starts_on: string | null;
  dismissed_week_starts_on: string | null;
};

/** One account's reset link, stored only as the hash of its secret (R-001, 0008). */
export type PasswordLinkRow = {
  account_id: string;
  /** Only the SHA-256 of the link's secret, never the secret itself. */
  secret_hash: Buffer;
  expires_at: Date;
};

/** One reset day change: the new day, when it starts, and the week it stretched or shortened (R-010, 0009). */
export type ResetDayChangeRow = {
  account_id: string;
  starts_on: string;
  day: number;
  stretched_from: string;
  created_at: Date;
};

/** One failed try, counted before its password is checked (R-001, 0008). */
export type FailedTryRow = {
  id: GeneratedAlways<string>;
  /** A SHA-256 of what was tried, never the email or account in readable form. */
  subject: Buffer;
  tried_at: Date;
};

/** What signing in may read and write. */
export type AccountsTables = {
  accounts: AccountRow;
  sessions: SessionRow;
  places: PlaceRow;
  password_links: PasswordLinkRow;
  failed_tries: FailedTryRow;
};

/** What product work may read and write. The product connection never leaves open-database.ts. */
export type ProductTables = {
  places: PlaceRow;
  projects: ProjectRow;
  tasks: TaskRow;
  resets: ResetRow;
  reset_items: ResetItemRow;
  reset_settings: ResetSettingRow;
  reset_day_changes: ResetDayChangeRow;
};

/** Everything, for migrations and tests. */
export type Tables = AccountsTables & ProductTables;
