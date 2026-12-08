import { isLocalDate, localDateTimeString } from "../domain/dates";
import type { Session, SessionDocument } from "../domain/types";
import { parseSessionDocument } from "./validation";

/** Minimal storage contract used by migration tests and the local repository. */
export interface StorageLike {
  /**
   * Reads a stored value or returns null when the key is absent.
   * @param key Storage key.
   * @returns Stored string or null when absent.
   */
  getItem(key: string): string | null;
  /**
   * Stores a string value under the given key.
   * @param key Storage key.
   * @param value String to persist.
   * @returns Nothing.
   */
  setItem(key: string, value: string): void;
}

/** Versioned key names; legacy keys are read-only migration sources. */
export const STORAGE_KEYS = {
  document: "yogaSadhanaV2:data",
  migrated: "yogaSadhanaV2:migrated",
  oldShambhavi: "yogaSadhana_shambhavi",
  oldIsha: "yogaSadhana_isha",
} as const;

/**
 * Loads v2 data or performs the one-time, non-destructive prototype migration.
 * @param storage Browser-like key/value storage.
 * @param now Current time used when an old record has no valid timestamp.
 * @returns The validated current document or newly migrated legacy document.
 */
export function loadOrMigrate(
  storage: StorageLike,
  now: Date = new Date(),
): SessionDocument {
  const existing = storage.getItem(STORAGE_KEYS.document);
  if (existing !== null) {
    const document = parseSessionDocument(JSON.parse(existing));
    if (JSON.stringify(JSON.parse(existing)) !== JSON.stringify(document)) {
      storage.setItem(STORAGE_KEYS.document, JSON.stringify(document));
    }
    if (storage.getItem(STORAGE_KEYS.migrated) !== "true") {
      storage.setItem(STORAGE_KEYS.migrated, "true");
    }
    return document;
  }

  const sessions = storage.getItem(STORAGE_KEYS.migrated) === "true"
    ? []
    : [
        ...readLegacy(storage.getItem(STORAGE_KEYS.oldShambhavi), "shambhavi", now),
        ...readLegacy(storage.getItem(STORAGE_KEYS.oldIsha), "isha", now),
      ];
  const document: SessionDocument = { schemaVersion: 2, sessions, commitments: [] };
  storage.setItem(STORAGE_KEYS.document, JSON.stringify(document));
  storage.setItem(STORAGE_KEYS.migrated, "true");
  return document;
}

/**
 * Reads valid legacy session objects and excludes only precisely identified demo records.
 * @param raw Legacy JSON value or null when the key is missing.
 * @param practice Practice associated with the legacy key.
 * @param now Current time used for migrated timestamps.
 * @returns Valid converted sessions, excluding only confirmed seed entries.
 */
function readLegacy(raw: string | null, practice: "shambhavi" | "isha", now: Date): Session[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Issue: prototype keys may contain invalid JSON. Rule: invalid legacy data starts empty.
    // Analysis: migration is best-effort and must not prevent a clean first launch.
    // Conclusion: ignore only the malformed legacy value and preserve the original key untouched.
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const migratedAt = now.toISOString();
  return parsed.flatMap((candidate: unknown) => {
    if (!candidate || typeof candidate !== "object") return [];
    const legacy = candidate as Record<string, unknown>;
    if (!isLegacySession(legacy)) return [];
    const legacyDate = legacy.date as string;
    // Issue: demo rows use small IDs only within the seeded date window.
    // Rule: remove a row only when both the numeric ID and inclusive date range match.
    // Analysis: ID alone would delete legitimate small-ID records outside that window.
    // Conclusion: preserve timestamp IDs and all records whose date is outside the seed range.
    if (
      typeof legacy.id === "number" &&
      legacy.id < 1_000_000 &&
      legacyDate >= "2025-11-15" &&
      legacyDate <= "2025-12-26"
    ) return [];

    const oldTimestamp = typeof legacy.timestamp === "string" &&
      Number.isFinite(Date.parse(legacy.timestamp))
      ? legacy.timestamp
      : migratedAt;
    const datetime = legacy.datetime as string;
    const common = {
      id: String(legacy.id),
      date: legacyDate,
      datetime,
      notes: typeof legacy.notes === "string" ? legacy.notes : "",
      createdAt: oldTimestamp,
      updatedAt: oldTimestamp,
      deletedAt: null,
    };
    const record: Session = practice === "shambhavi"
      ? {
          ...common,
          practice,
          sessionType: typeof legacy.sessionType === "string" ? legacy.sessionType : "morning",
          version: typeof legacy.version === "string" ? legacy.version : "",
          duration: "",
        }
      : {
          ...common,
          practice,
          sessionType: "daily",
          version: "",
          duration: typeof legacy.duration === "string" ? legacy.duration : "",
        };
    return [record];
  });
}

/**
 * Checks the legacy fields required to preserve a valid old practice record.
 * @param value Candidate legacy object.
 * @returns Whether it has an identifier and valid stored local date/time fields.
 */
function isLegacySession(value: Record<string, unknown>): boolean {
  return (typeof value.id === "number" || typeof value.id === "string") &&
    typeof value.date === "string" && isLocalDate(value.date) &&
    typeof value.datetime === "string" &&
    localDateTimeString(new Date(value.datetime)) === value.datetime &&
    (value.notes === undefined || typeof value.notes === "string");
}
