/**
 * The tables as Kysely sees them. Columns arrive with the feature that uses them.
 * Sign-in uses `AccountsTables`; product work uses `ProductTables`.
 */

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
  created_at: Date;
  updated_at: Date;
};

/** What signing in may read and write. */
export type AccountsTables = {
  accounts: AccountRow;
  sessions: SessionRow;
  places: PlaceRow;
};

/** What product work may read and write. The product connection never leaves open-database.ts. */
export type ProductTables = {
  places: PlaceRow;
  tasks: TaskRow;
};

/** Everything, for migrations and tests. */
export type Tables = AccountsTables & ProductTables;
