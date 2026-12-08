import { addLocalDays, localDateFromString, localDateString } from "./dates";
import { calculateStreak } from "./stats";
import type { Commitment, Session, SodarshanSession } from "./types";

/** Counts and duration totals for active Sodarshan sessions. */
export interface SodarshanStats {
  /** Consecutive Sodarshan practice days. */
  streak: number;
  /** Number of active Sodarshan sessions. */
  totalSessions: number;
  /** Sum of recorded Sodarshan lengths. */
  totalMinutes: number;
  /** Counts indexed by session length. */
  counts: Record<16 | 32 | 62, number>;
  /** Most recent session date, or null when no session exists. */
  lastDate: string | null;
}

/** Session counts and first/most-recent dates for one progression step. */
export interface SodarshanProgressionStep {
  /** Length represented by this step. */
  lengthMinutes: 16 | 32 | 62;
  /** Number of active sessions at this length. */
  sessions: number;
  /** Earliest matching local date, or null. */
  firstDate: string | null;
  /** Latest matching local date, or null. */
  lastDate: string | null;
  /** Whether at least one session reached this step. */
  reached: boolean;
}

/** Commitment state for one local calendar day. */
export type CommitmentDayState = "complete" | "missed" | "today" | "future";

/** One dated circle in a commitment progress grid. */
export interface CommitmentDay {
  /** Local calendar date represented by the circle. */
  date: string;
  /** Completion state for the date. */
  state: CommitmentDayState;
}

/** Derived commitment information for the commitment panel. */
export interface CommitmentProgress {
  /** Date and state for each commitment day. */
  days: CommitmentDay[];
  /** Number of dates completed to the required length. */
  daysCompleted: number;
  /** One-based current day, clamped to the commitment range. */
  dayNumber: number;
  /** Whether the commitment can currently be continued. */
  active: boolean;
  /** Whether it was ended early or its final date has passed. */
  finished: boolean;
  /** Inclusive last local date in the commitment. */
  endDate: string;
}

/**
 * Calculates Sodarshan-only totals and a streak using the shared date-streak rule.
 * @param sessions All active and deleted practice sessions.
 * @param now Current device-local date and time.
 * @returns Sodarshan session statistics.
 */
export function calculateSodarshanStats(
  sessions: readonly Session[],
  now: Date = new Date(),
): SodarshanStats {
  const sodarshan = activeSodarshan(sessions);
  const counts: Record<16 | 32 | 62, number> = { 16: 0, 32: 0, 62: 0 };
  for (const session of sodarshan) counts[session.lengthMinutes] += 1;
  return {
    streak: calculateStreak(sodarshan, "sodarshan", now),
    totalSessions: sodarshan.length,
    totalMinutes: sodarshan.reduce((total, session) => total + session.lengthMinutes, 0),
    counts,
    lastDate: sodarshan.map((session) => session.date).sort().at(-1) ?? null,
  };
}

/**
 * Returns count and first/last-date information for the three progression lengths.
 * @param sessions All active and deleted practice sessions.
 * @returns Steps ordered from 16 to 62 minutes.
 */
export function getSodarshanProgression(
  sessions: readonly Session[],
): SodarshanProgressionStep[] {
  const sodarshan = activeSodarshan(sessions);
  return ([16, 32, 62] as const).map((lengthMinutes) => {
    const matching = sodarshan
      .filter((session) => session.lengthMinutes === lengthMinutes)
      .map((session) => session.date)
      .sort();
    return {
      lengthMinutes,
      sessions: matching.length,
      firstDate: matching[0] ?? null,
      lastDate: matching.at(-1) ?? null,
      reached: matching.length > 0,
    };
  });
}

/**
 * Derives each commitment circle from eligible sessions and the local calendar.
 * @param commitment Commitment being displayed.
 * @param sessions All active and deleted practice sessions.
 * @param today Current local YYYY-MM-DD date.
 * @returns Dates, states, completed count, and lifecycle flags.
 */
export function getCommitmentProgress(
  commitment: Commitment,
  sessions: readonly Session[],
  today: string,
): CommitmentProgress {
  const endDate = localDateString(addLocalDays(
    localDateFromString(commitment.startDate),
    commitment.days - 1,
  ));
  const endedDate = commitment.endedAt ? localDateString(new Date(commitment.endedAt)) : null;
  const effectiveEnd = endedDate && endedDate < endDate ? endedDate : endDate;
  const completedDates = new Set(
    activeSodarshan(sessions)
      .filter((session) =>
        session.lengthMinutes >= commitment.lengthMinutes &&
        session.date >= commitment.startDate &&
        session.date <= effectiveEnd,
      )
      .map((session) => session.date),
  );
  const days = Array.from({ length: commitment.days }, (_unused, index) => {
    const date = localDateString(addLocalDays(localDateFromString(commitment.startDate), index));
    const state: CommitmentDayState = date > effectiveEnd
      ? "future"
      : completedDates.has(date)
        ? "complete"
        : date === today
          ? "today"
          : date < today
            ? "missed"
            : "future";
    return { date, state };
  });
  const dayNumber = Math.min(commitment.days, Math.max(1,
    Math.round((localDateFromString(today).getTime() -
      localDateFromString(commitment.startDate).getTime()) / 86_400_000) + 1,
  ));
  const finished = commitment.endedAt !== null || today > endDate;
  return {
    days,
    daysCompleted: completedDates.size,
    dayNumber,
    active: commitment.endedAt === null &&
      today >= commitment.startDate && today <= endDate,
    finished,
    endDate,
  };
}

/**
 * Returns whether a commitment remains in its scheduled active date range.
 * @param commitment Candidate commitment.
 * @param today Current local YYYY-MM-DD date.
 * @returns Whether it is the one commitment that may currently be active.
 */
export function isCommitmentActive(commitment: Commitment, today: string): boolean {
  if (commitment.deletedAt !== null || commitment.endedAt !== null) return false;
  const endDate = localDateString(addLocalDays(
    localDateFromString(commitment.startDate),
    commitment.days - 1,
  ));
  return today >= commitment.startDate && today <= endDate;
}

/**
 * Filters active Sodarshan sessions with a type guard for domain calculations.
 * @param sessions All active and deleted practice sessions.
 * @returns Active Sodarshan sessions.
 */
function activeSodarshan(sessions: readonly Session[]): SodarshanSession[] {
  return sessions.filter(
    (session): session is SodarshanSession =>
      session.practice === "sodarshan" && session.deletedAt === null,
  );
}
