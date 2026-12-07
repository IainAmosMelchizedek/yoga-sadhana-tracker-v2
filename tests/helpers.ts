import type { Session, SessionDocument } from "../src/domain/types";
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
  overrides: Partial<Session> = {},
): Session {
  return {
    id: "session-1",
    practice: "shambhavi",
    date: "2026-01-15",
    datetime: "2026-01-15T21:15",
    sessionType: "morning",
    version: "full",
    duration: "",
    notes: "",
    createdAt: "2026-01-16T02:15:00.000Z",
    updatedAt: "2026-01-16T02:15:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

/** Creates a schema-versioned fixture suitable for repository import/export tests. */
export function makeDocument(sessions: Session[] = []): SessionDocument {
  return { schemaVersion: 1, sessions };
}
