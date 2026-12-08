import { isLocalDate, isLocalDateTime, localDateString } from "../domain/dates";
import { isCommitmentActive } from "../domain/sodarshan";
import type { Commitment, Session, SessionDocument } from "../domain/types";

/**
 * Validates the exact versioned document accepted by backup restore.
 * @param input Untrusted parsed JSON value.
 * @returns A validated schema-version 2 document, migrating version 1 if needed.
 * @throws Error when the document, a session, or a commitment does not match the schema.
 */
export function parseSessionDocument(input: unknown): SessionDocument {
  // Issue: restoring unchecked JSON could corrupt the active data document.
  // Rule: accept schema v1 or v2 only after validating every record field.
  // Analysis: validate before the repository replaces stored data.
  // Conclusion: reject malformed imports with a specific message and preserve current data.
  if (!input || typeof input !== "object") throw new Error("Backup must contain a JSON object.");
  const document = input as {
    schemaVersion?: unknown;
    sessions?: unknown;
    commitments?: unknown;
  };
  if ((document.schemaVersion !== 1 && document.schemaVersion !== 2) ||
      !Array.isArray(document.sessions)) {
    throw new Error("Backup schema is not supported.");
  }
  if (!document.sessions.every(isSession)) {
    throw new Error("Backup contains an invalid session record.");
  }
  const sessions = document.sessions as Session[];
  if (document.schemaVersion === 1) {
    return { schemaVersion: 2, sessions, commitments: [] };
  }
  if (!Array.isArray(document.commitments) ||
      !document.commitments.every(isCommitment)) {
    throw new Error("Backup contains an invalid commitment record.");
  }
  const commitments = document.commitments as Commitment[];
  const today = localDateString(new Date());
  if (commitments.filter((commitment) => isCommitmentActive(commitment, today)).length > 1) {
    throw new Error("Backup contains more than one active commitment.");
  }
  return {
    schemaVersion: 2,
    sessions,
    commitments,
  };
}

/**
 * Checks a record against all required v1 fields and local date formats.
 * @param value Candidate untrusted session value.
 * @returns Whether the value satisfies one supported Session shape.
 */
function isSession(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<Session>;
  const commonFields = typeof session.id === "string" &&
    typeof session.date === "string" && isLocalDate(session.date) &&
    typeof session.datetime === "string" && isLocalDateTime(session.datetime) &&
    typeof session.notes === "string" &&
    typeof session.createdAt === "string" && Number.isFinite(Date.parse(session.createdAt)) &&
    typeof session.updatedAt === "string" && Number.isFinite(Date.parse(session.updatedAt)) &&
    (session.deletedAt === null ||
      (typeof session.deletedAt === "string" && Number.isFinite(Date.parse(session.deletedAt))));
  if (!commonFields) return false;
  if (session.practice === "sodarshan") {
    return (session.lengthMinutes === 16 || session.lengthMinutes === 32 ||
      session.lengthMinutes === 62) &&
      (session.source === "guided" || session.source === "manual");
  }
  return (session.practice === "shambhavi" || session.practice === "isha") &&
    typeof session.sessionType === "string" &&
    typeof session.version === "string" &&
    typeof session.duration === "string";
}

/**
 * Checks required commitment fields, local date, bounds, and nullable ISO timestamps.
 * @param value Candidate untrusted commitment value.
 * @returns Whether the value satisfies the schema-v2 Commitment shape.
 */
function isCommitment(value: unknown): value is Commitment {
  if (!value || typeof value !== "object") return false;
  const commitment = value as Partial<Commitment>;
  return typeof commitment.id === "string" &&
    (commitment.lengthMinutes === 16 || commitment.lengthMinutes === 32 ||
      commitment.lengthMinutes === 62) &&
    Number.isInteger(commitment.days) && commitment.days! >= 1 && commitment.days! <= 365 &&
    typeof commitment.startDate === "string" && isLocalDate(commitment.startDate) &&
    typeof commitment.createdAt === "string" && Number.isFinite(Date.parse(commitment.createdAt)) &&
    typeof commitment.updatedAt === "string" && Number.isFinite(Date.parse(commitment.updatedAt)) &&
    (commitment.endedAt === null ||
      (typeof commitment.endedAt === "string" && Number.isFinite(Date.parse(commitment.endedAt)))) &&
    (commitment.deletedAt === null ||
      (typeof commitment.deletedAt === "string" && Number.isFinite(Date.parse(commitment.deletedAt))));
}
