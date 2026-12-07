import type { Session } from "./types";

/**
 * Checks the one-morning/one-evening Shambhavi limit for an active date.
 * @param sessions Active and deleted records to inspect.
 * @param date Local date being saved.
 * @param sessionType Morning or evening type being saved.
 * @param excludeId Existing record ignored when editing, when supplied.
 * @returns Whether a different active session already uses that date and type.
 */
export function hasShambhaviDuplicate(
  sessions: readonly Session[],
  date: string,
  sessionType: string,
  excludeId?: string,
): boolean {
  // Issue: editing or manually recording can create a second practice of one type per date.
  // Rule: an active Shambhavi morning/evening may occur at most once per local calendar day.
  // Analysis: deleted entries are not practice records, and editing must ignore its own ID.
  // Conclusion: reject only a different active Shambhavi entry with the same date and type.
  return sessions.some((session) =>
    session.deletedAt === null &&
    session.practice === "shambhavi" &&
    session.date === date &&
    session.sessionType === sessionType &&
    session.id !== excludeId,
  );
}
