import type { Commitment, Practice, Session, SessionDocument } from "../src/domain/types";
import type { StorageLike } from "../src/storage/migration";

/** Provides isolated in-memory string storage for repository and migration tests. */
export class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();

  /** Initializes storage from optional key/value fixtures. */
  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) this.values.set(key, value);
  }

  /** Returns a value or null when no fixture was stored. */
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  /** Stores a string value without mutating existing fixture strings. */
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  /** Copies the current entries for assertions about untouched legacy keys. */
  snapshot(): Record<string, string> {
    return Object.fromEntries(this.values);
  }
}

/** Creates a fully populated session fixture with stable local date fields. */
export function makeSession(
  overrides: {
    id?: string;
    practice?: Practice;
    date?: string;
    datetime?: string;
    sessionType?: string;
    version?: string;
    duration?: string;
    lengthMinutes?: 16 | 32 | 62;
    source?: "guided" | "manual";
    notes?: string;
    createdAt?: string;
    updatedAt?: string;
    deletedAt?: string | null;
  } = {},
): Session {
  const common = {
    id: overrides.id ?? "session-1",
    date: overrides.date ?? "2026-01-15",
    datetime: overrides.datetime ?? "2026-01-15T21:15",
    notes: overrides.notes ?? "",
    createdAt: overrides.createdAt ?? "2026-01-16T02:15:00.000Z",
    updatedAt: overrides.updatedAt ?? "2026-01-16T02:15:00.000Z",
    deletedAt: overrides.deletedAt ?? null,
  };
  if (overrides.practice === "sodarshan") {
    return {
      ...common,
      practice: "sodarshan",
      lengthMinutes: overrides.lengthMinutes ?? 16,
      source: overrides.source ?? "manual",
    };
  }
  if (overrides.practice === "isha") {
    return {
      ...common,
      practice: "isha",
      sessionType: overrides.sessionType ?? "daily",
      version: overrides.version ?? "",
      duration: overrides.duration ?? "15 minutes",
    };
  }
  return {
    ...common,
    practice: "shambhavi",
    sessionType: overrides.sessionType ?? "morning",
    version: overrides.version ?? "full",
    duration: overrides.duration ?? "",
  };
}

/** Creates a schema-versioned fixture suitable for repository import/export tests. */
export function makeDocument(sessions: Session[] = []): SessionDocument {
  return { schemaVersion: 2, sessions, commitments: [] };
}

/** Creates a valid commitment fixture anchored to a stable local date. */
export function makeCommitment(overrides: Partial<Commitment> = {}): Commitment {
  return {
    id: "commitment-1",
    lengthMinutes: 16,
    days: 40,
    startDate: "2026-01-01",
    createdAt: "2026-01-01T12:00:00.000Z",
    updatedAt: "2026-01-01T12:00:00.000Z",
    endedAt: null,
    deletedAt: null,
    ...overrides,
  };
}
