import { isLocalDate, isLocalDateTime } from "../domain/dates";
import type { Session, SessionDocument } from "../domain/types";

/**
 * Validates the exact versioned document accepted by backup restore.
 * @param input Untrusted parsed JSON value.
 * @returns A validated schema-version 1 document.
 * @throws Error when the document or any session does not match the schema.
 */
export function parseSessionDocument(input: unknown): SessionDocument {
  // Issue: restoring unchecked JSON could corrupt the active data document.
  // Rule: accept only schema v1 with every required session field in its defined format.
  // Analysis: validate before the repository replaces stored data.
  // Conclusion: reject malformed imports with a specific message and preserve current data.
  if (!input || typeof input !== "object") throw new Error("Backup must contain a JSON object.");
  const document = input as Partial<SessionDocument>;
  if (document.schemaVersion !== 1 || !Array.isArray(document.sessions)) {
    throw new Error("Backup schema is not supported.");
  }
  if (!document.sessions.every(isSession)) {
    throw new Error("Backup contains an invalid session record.");
  }
  return { schemaVersion: 1, sessions: document.sessions };
}

/**
 * Checks a record against all required v1 fields and local date formats.
 * @param value Candidate untrusted session value.
 * @returns Whether the value satisfies the schema-v1 Session shape.
 */
function isSession(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<Session>;
  return typeof session.id === "string" &&
    (session.practice === "shambhavi" || session.practice === "isha") &&
    typeof session.date === "string" && isLocalDate(session.date) &&
    typeof session.datetime === "string" && isLocalDateTime(session.datetime) &&
    typeof session.sessionType === "string" &&
    typeof session.version === "string" &&
    typeof session.duration === "string" &&
    typeof session.notes === "string" &&
    typeof session.createdAt === "string" && Number.isFinite(Date.parse(session.createdAt)) &&
    typeof session.updatedAt === "string" && Number.isFinite(Date.parse(session.updatedAt)) &&
    (session.deletedAt === null ||
      (typeof session.deletedAt === "string" && Number.isFinite(Date.parse(session.deletedAt))));
}
