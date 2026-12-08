/** Practice names stored in every versioned session document. */
export type Practice = "shambhavi" | "isha" | "sodarshan";

/** Fields shared by every practice session. */
interface SessionBase {
  /** Stable record identifier; new local records use a UUID. */
  id: string;
  /** Device-local calendar date in YYYY-MM-DD form. */
  date: string;
  /** Device-local date and time in YYYY-MM-DDTHH:MM form. */
  datetime: string;
  /** User-entered notes. */
  notes: string;
  /** ISO timestamp when this record was created. */
  createdAt: string;
  /** ISO timestamp when this record was last modified. */
  updatedAt: string;
  /** ISO timestamp for a soft deletion, or null while active. */
  deletedAt: string | null;
}

/** A Shambhavi session record. */
export interface ShambhaviSession extends SessionBase {
  /** Practice associated with the record. */
  practice: "shambhavi";
  /** Shambhavi type is morning/evening. */
  sessionType: string;
  /** Shambhavi version is full or core. */
  version: string;
  /** Practice duration label; empty for Shambhavi. */
  duration: string;
}

/** An Isha Kriya session record. */
export interface IshaSession extends SessionBase {
  /** Practice associated with the record. */
  practice: "isha";
  /** Isha sessions use the daily session type. */
  sessionType: string;
  /** Isha sessions do not have a version. */
  version: string;
  /** Isha practice duration label. */
  duration: string;
}

/** A Sodarshan Chakra Kriya session record. */
export interface SodarshanSession extends SessionBase {
  /** Practice associated with the record. */
  practice: "sodarshan";
  /** Selected Sodarshan track length. */
  lengthMinutes: 16 | 32 | 62;
  /** Whether the session was completed from guided audio or entered manually. */
  source: "guided" | "manual";
}

/** A session record shared by local storage, exports, and future sync providers. */
export type Session = ShambhaviSession | IshaSession | SodarshanSession;

/** A persisted Sodarshan practice commitment. */
export interface Commitment {
  /** Stable record identifier. */
  id: string;
  /** Minimum session length that completes a commitment day. */
  lengthMinutes: 16 | 32 | 62;
  /** Number of calendar days in the commitment. */
  days: number;
  /** First commitment date in local YYYY-MM-DD form. */
  startDate: string;
  /** ISO timestamp when this record was created. */
  createdAt: string;
  /** ISO timestamp when this record was last modified. */
  updatedAt: string;
  /** ISO timestamp when the active commitment was ended early. */
  endedAt: string | null;
  /** ISO timestamp for a soft deletion, or null while active. */
  deletedAt: string | null;
}

/** Versioned on-device data stored as one atomic JSON document. */
export interface SessionDocument {
  /** Current storage schema version. */
  schemaVersion: 2;
  /** All active and soft-deleted session records. */
  sessions: Session[];
  /** All active and soft-deleted Sodarshan commitments. */
  commitments: Commitment[];
}

/** Editable fields accepted by the session repository. */
export interface SessionChanges {
  /** Local practice date. */
  date: string;
  /** Local practice date and time. */
  datetime: string;
  /** Shambhavi or Isha session type. */
  sessionType?: string;
  /** Shambhavi version. */
  version?: string;
  /** Isha duration. */
  duration?: string;
  /** Sodarshan session length. */
  lengthMinutes?: 16 | 32 | 62;
  /** Sodarshan input source. */
  source?: "guided" | "manual";
  /** User-entered notes. */
  notes: string;
}
