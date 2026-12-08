import type { Session } from "./types";

/** The seven filled mandala states, plus an empty day. */
export type DayStatus =
  | "perfect"
  | "both-shambhavi"
  | "ms-isha"
  | "es-isha"
  | "ms-only"
  | "es-only"
  | "isha-only"
  | "empty";

/**
 * Describes the practices completed on one local calendar date.
 * @param date Local YYYY-MM-DD date to inspect.
 * @param sessions Stored session records; tombstones are ignored.
 * @returns The matching status class or empty when no practice was logged.
 */
export function getDayStatus(date: string, sessions: readonly Session[]): DayStatus {
  // Protected: the owner requires the established seven-state precedence to remain unchanged.
  // The more complete MS + ES + Isha state must win before its overlapping partial states.
  const active = sessions.filter((session) => session.deletedAt === null && session.date === date);
  const morning = active.some(
    (session) => session.practice === "shambhavi" && session.sessionType === "morning",
  );
  const evening = active.some(
    (session) => session.practice === "shambhavi" && session.sessionType === "evening",
  );
  const isha = active.some((session) => session.practice === "isha");

  if (morning && evening && isha) return "perfect";
  if (morning && evening) return "both-shambhavi";
  if (morning && isha) return "ms-isha";
  if (evening && isha) return "es-isha";
  if (morning) return "ms-only";
  if (evening) return "es-only";
  if (isha) return "isha-only";
  return "empty";
}

/**
 * Gets the sorted local dates used for cycle progress and mandala placement.
 * @param sessions Stored records; only active practice dates are included.
 * @returns Unique local dates in ascending order.
 */
export function getPracticeDates(sessions: readonly Session[]): string[] {
  return [...new Set(
    sessions.filter((session) =>
      session.deletedAt === null &&
      (session.practice === "shambhavi" || session.practice === "isha"),
    ).map((session) => session.date),
  )].sort();
}

/**
 * Returns the date entries for the current 40-day cycle.
 * @param sessions Stored records used to determine completed practice days.
 * @returns Up to 40 active practice dates from the current cycle.
 */
export function getCurrentCycleDates(sessions: readonly Session[]): string[] {
  const dates = getPracticeDates(sessions);
  const completedCycles = Math.floor(dates.length / 40);
  return dates.slice(completedCycles * 40, completedCycles * 40 + 40);
}
