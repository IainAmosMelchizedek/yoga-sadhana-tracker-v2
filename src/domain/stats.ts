import { addLocalDays, localDateFromString, localDateString } from "./dates";
import { getPracticeDates } from "./mandala";
import type { Practice, Session } from "./types";

/** Dashboard values derived from the distinct days that contain practice. */
export interface JourneyStats {
  /** One-based current cycle number. */
  cycle: number;
  /** Number of distinct practice days in the current cycle. */
  dayInCycle: number;
  /** Number of days remaining before the next cycle. */
  daysLeft: number;
  /** Percentage of the current cycle completed. */
  cyclePercent: number;
  /** Percentage of the nine-cycle journey completed. */
  journeyPercent: number;
  /** Number of distinct calendar days with any active practice. */
  practiceDays: number;
}

/** Home-only values used by the dashboard and its status message. */
export interface HomeDashboardData {
  /** Active Shambhavi and Isha sessions used for every Home count. */
  sessions: Session[];
  /** Cycle and journey numbers derived from Home practice dates. */
  journey: JourneyStats;
  /** Active Shambhavi count. */
  shambhaviTotal: number;
  /** Active Isha count. */
  ishaTotal: number;
  /** Existing dashboard status copy. */
  statusMessage: string;
}

/**
 * Calculates the 40-day cycle and nine-cycle journey progression.
 * @param sessions Active and deleted records to analyze; deleted records are ignored.
 * @returns Dashboard cycle, day, remaining-day, and percentage values.
 */
export function calculateJourneyStats(sessions: readonly Session[]): JourneyStats {
  // Issue: seeded demo data obscured how the original dashboard handles cycle boundaries.
  // Rule: count 40 distinct practice days per cycle and divide completed cycles by nine.
  // Analysis: the prototype did not cap cycle number or journey percentage after cycle nine.
  // Conclusion: preserve the original floor-based calculations, including progress beyond 100%.
  const practiceDays = getPracticeDates(sessions).length;
  const completedCycles = Math.floor(practiceDays / 40);
  const daysInCurrentCycle = practiceDays % 40;
  return {
    cycle: completedCycles + 1,
    dayInCycle: daysInCurrentCycle || 1,
    daysLeft: 40 - daysInCurrentCycle,
    cyclePercent: Math.floor((daysInCurrentCycle / 40) * 100),
    journeyPercent: Math.floor((completedCycles / 9) * 100),
    practiceDays,
  };
}

/**
 * Counts consecutive dates ending today or, if absent, yesterday.
 * @param sessions Records considered for the streak.
 * @param practice Optional practice filter for per-practice streaks.
 * @param now Current device-local time used as the streak endpoint.
 * @returns Number of consecutive local calendar dates.
 */
export function calculateStreak(
  sessions: readonly Session[],
  practice?: Practice,
  now: Date = new Date(),
): number {
  const practicedDates = new Set(
    sessions
      .filter((session) => session.deletedAt === null && (!practice || session.practice === practice))
      .map((session) => session.date),
  );
  let date = localDateString(now);
  if (!practicedDates.has(date)) date = localDateString(addLocalDays(now, -1));

  let streak = 0;
  for (let index = 0; index < 400 && practicedDates.has(date); index += 1) {
    streak += 1;
    date = localDateString(addLocalDays(localDateFromString(date), -1));
  }
  return streak;
}

/**
 * Returns active records only so screens and exports cannot count tombstones.
 * @param sessions Stored active and deleted records.
 * @returns A new array containing only non-deleted sessions.
 */
export function activeSessions(sessions: readonly Session[]): Session[] {
  return sessions.filter((session) => session.deletedAt === null);
}

/**
 * Filters active Shambhavi and Isha records for the established Home dashboard.
 * @param sessions Active and deleted practice records.
 * @returns Active Home dashboard sessions, excluding independent practice types.
 */
export function homeSessions(sessions: readonly Session[]): Session[] {
  return sessions.filter((session) =>
    session.deletedAt === null &&
    (session.practice === "shambhavi" || session.practice === "isha"),
  );
}

/**
 * Calculates all Home dashboard outputs from Shambhavi and Isha sessions only.
 * @param sessions Active and deleted practice records.
 * @returns Home session list, journey values, practice totals, and status text.
 */
export function calculateHomeDashboard(
  sessions: readonly Session[],
): HomeDashboardData {
  const active = homeSessions(sessions);
  const journey = calculateJourneyStats(active);
  const shambhaviTotal = active.filter((session) => session.practice === "shambhavi").length;
  const ishaTotal = active.filter((session) => session.practice === "isha").length;
  const completedCycles = Math.floor(journey.practiceDays / 40);
  const statusMessage = journey.practiceDays === 0
    ? "0 sessions across 0 days of dedicated practice"
    : journey.practiceDays < 40
      ? `${active.length} sessions across ${journey.practiceDays} days of dedicated practice`
      : `${active.length} sessions across ${completedCycles} completed cycle${completedCycles > 1 ? "s" : ""} (${journey.practiceDays} days)`;
  return { sessions: active, journey, shambhaviTotal, ishaTotal, statusMessage };
}
