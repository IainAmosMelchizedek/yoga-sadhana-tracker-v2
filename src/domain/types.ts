/** Practice names stored in every versioned session document. */
export type Practice = "shambhavi" | "isha";

/** A session record shared by local storage, exports, and future sync providers. */
export interface Session {
  /** Stable record identifier; new local records use a UUID. */
  id: string;
  /** Practice associated with the record. */
  practice: Practice;
  /** Device-local calendar date in YYYY-MM-DD form. */
  date: string;
  /** Device-local date and time in YYYY-MM-DDTHH:MM form. */
  datetime: string;
  /** Shambhavi type is morning/evening; Isha type is daily. */
  sessionType: string;
  /** Shambhavi version is full/core; empty for Isha sessions. */
  version: string;
  /** Practice duration label; empty if not recorded for Shambhavi. */
  duration: string;
  /** User-entered notes. */
  notes: string;
  /** ISO timestamp when this record was created. */
  createdAt: string;
  /** ISO timestamp when this record was last modified. */
  updatedAt: string;
  /** ISO timestamp for a soft deletion, or null while active. */
  deletedAt: string | null;
}

/** Versioned on-device data stored as one atomic JSON document. */
export interface SessionDocument {
  /** Current storage schema version. */
  schemaVersion: 1;
  /** All active and soft-deleted session records. */
  sessions: Session[];
}

/** Editable fields accepted by the session repository. */
export type SessionChanges = Pick<
  Session,
  "date" | "datetime" | "sessionType" | "version" | "duration" | "notes"
>;
