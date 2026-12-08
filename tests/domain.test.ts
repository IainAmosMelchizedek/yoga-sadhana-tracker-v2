import { describe, expect, it } from "vitest";
import { buildCsv, escapeCsvField } from "../src/domain/csv";
import {
  isLocalDate,
  isLocalDateTime,
  localDateString,
  localDateTimeString,
} from "../src/domain/dates";
import { hasShambhaviDuplicate } from "../src/domain/duplicates";
import { getDayStatus, getCurrentCycleDates } from "../src/domain/mandala";
import {
  activeSessions,
  calculateHomeDashboard,
  calculateJourneyStats,
  calculateStreak,
  homeSessions,
} from "../src/domain/stats";
import {
  calculateSodarshanStats,
  getCommitmentProgress,
  getSodarshanProgression,
} from "../src/domain/sodarshan";
import { getSodarshanTimetable } from "../src/content/sodarshan";
import type { Session } from "../src/domain/types";
import { makeCommitment, makeSession } from "./helpers";

process.env.TZ = "America/Detroit";

describe("local date helpers", () => {
  it("formats an evening in UTC-5 using its local calendar date and time", () => {
    const evening = new Date("2026-01-16T02:15:00.000Z");
    expect(evening.getTimezoneOffset()).toBe(300);
    expect(localDateString(evening)).toBe("2026-01-15");
    expect(localDateTimeString(evening)).toBe("2026-01-15T21:15");
    expect(isLocalDate("2026-01-15")).toBe(true);
    expect(isLocalDateTime("2026-01-15T21:15")).toBe(true);
    expect(isLocalDate("2026-02-31")).toBe(false);
    expect(isLocalDateTime("2026-01-15T25:00")).toBe(false);
  });
});

describe("practice journey stats", () => {
  it.each([
    [0, 1, 1, 40, 0],
    [1, 1, 1, 39, 0],
    [39, 1, 39, 1, 0],
    [40, 2, 1, 40, 11],
    [41, 2, 1, 39, 11],
    [360, 10, 1, 40, 100],
    [400, 11, 1, 40, 111],
  ])("calculates cycle maths at %i practice days", (days, cycle, dayInCycle, daysLeft, journeyPercent) => {
    const sessions = sessionsForDays(days);
    expect(calculateJourneyStats(sessions)).toMatchObject({
      cycle,
      dayInCycle,
      daysLeft,
      journeyPercent,
      cyclePercent: days % 40 === 0 ? 0 : Math.floor(((days % 40) / 40) * 100),
    });
  });

  it("counts a streak from today or falls back to yesterday", () => {
    const today = new Date(2026, 0, 15, 20, 0);
    const sessions = [
      makeSession({ id: "today", date: "2026-01-15" }),
      makeSession({ id: "yesterday", date: "2026-01-14", practice: "isha" }),
      makeSession({ id: "two-days", date: "2026-01-13", practice: "isha" }),
      makeSession({ id: "deleted", date: "2026-01-12", deletedAt: "2026-01-13T00:00:00Z" }),
    ];
    expect(calculateStreak(sessions, undefined, today)).toBe(3);
    expect(calculateStreak(sessions.filter((session) => session.id !== "today"), "isha", today)).toBe(2);
    expect(calculateStreak(sessions, "shambhavi", today)).toBe(1);
  });

  it("excludes soft-deleted sessions from active views and cycle dates", () => {
    const deleted = makeSession({ deletedAt: "2026-01-16T02:15:00.000Z" });
    expect(activeSessions([deleted])).toEqual([]);
    expect(getCurrentCycleDates([deleted])).toEqual([]);
    expect(calculateJourneyStats([deleted]).practiceDays).toBe(0);
  });

  it("keeps every Home dashboard value and mandala circle unchanged by Sodarshan", () => {
    const home = [
      makeSession({ id: "shambhavi", date: "2026-01-15" }),
      makeSession({ id: "isha", practice: "isha", date: "2026-01-14" }),
    ];
    const sodarshan = makeSession({
      id: "sodarshan-only",
      practice: "sodarshan",
      date: "2026-01-13",
      lengthMinutes: 62,
    });
    const combined = [...home, sodarshan];
    expect(calculateHomeDashboard(combined)).toEqual(calculateHomeDashboard(home));
    expect(homeSessions(combined)).toEqual(home);
    expect(homeSessions(combined)).toHaveLength(2);
    expect(calculateJourneyStats(combined)).toEqual(calculateJourneyStats(home));
    expect(getCurrentCycleDates(combined)).toEqual(getCurrentCycleDates(home));
    expect(getDayStatus("2026-01-13", combined)).toBe("empty");
    expect(getDayStatus("2026-01-13", home)).toBe("empty");
    expect(homeSessions(combined).filter((session) => session.practice === "shambhavi")).toHaveLength(1);
    expect(homeSessions(combined).filter((session) => session.practice === "isha")).toHaveLength(1);
    expect(homeSessions([sodarshan])).toEqual([]);
    expect(calculateJourneyStats([sodarshan]).practiceDays).toBe(0);
    expect(getCurrentCycleDates([sodarshan])).toEqual([]);
  });
});

describe("Sodarshan stats and progression", () => {
  it("counts Sodarshan streak, sessions, minutes, lengths, and last date only", () => {
    const now = new Date(2026, 0, 15, 12);
    const sessions = [
      makeSession({ id: "today-16", practice: "sodarshan", date: "2026-01-15", lengthMinutes: 16 }),
      makeSession({ id: "yesterday-32", practice: "sodarshan", date: "2026-01-14", lengthMinutes: 32 }),
      makeSession({ id: "two-days-62", practice: "sodarshan", date: "2026-01-13", lengthMinutes: 62 }),
      makeSession({ id: "other", practice: "isha", date: "2026-01-15" }),
      makeSession({
        id: "deleted",
        practice: "sodarshan",
        date: "2026-01-12",
        deletedAt: "2026-01-13T00:00:00Z",
      }),
    ];
    expect(calculateSodarshanStats(sessions, now)).toEqual({
      streak: 3,
      totalSessions: 3,
      totalMinutes: 110,
      counts: { 16: 1, 32: 1, 62: 1 },
      lastDate: "2026-01-15",
    });
  });

  it("returns each progression length's count and first/most recent dates", () => {
    const sessions = [
      makeSession({ id: "first-16", practice: "sodarshan", date: "2026-01-12", lengthMinutes: 16 }),
      makeSession({ id: "last-16", practice: "sodarshan", date: "2026-01-15", lengthMinutes: 16 }),
      makeSession({ id: "32", practice: "sodarshan", date: "2026-01-14", lengthMinutes: 32 }),
    ];
    expect(getSodarshanProgression(sessions)).toEqual([
      { lengthMinutes: 16, sessions: 2, firstDate: "2026-01-12", lastDate: "2026-01-15", reached: true },
      { lengthMinutes: 32, sessions: 1, firstDate: "2026-01-14", lastDate: "2026-01-14", reached: true },
      { lengthMinutes: 62, sessions: 0, firstDate: null, lastDate: null, reached: false },
    ]);
  });
});

describe("Sodarshan commitments and timetable", () => {
  it("assigns complete, missed, today, and future days using the minimum length rule", () => {
    const commitment = makeCommitment({
      lengthMinutes: 32,
      days: 4,
      startDate: "2026-01-12",
    });
    const sessions = [
      makeSession({ id: "long-enough", practice: "sodarshan", date: "2026-01-12", lengthMinutes: 62 }),
      makeSession({ id: "too-short", practice: "sodarshan", date: "2026-01-13", lengthMinutes: 16 }),
    ];
    const progress = getCommitmentProgress(commitment, sessions, "2026-01-14");
    expect(progress.days.map((day) => day.state)).toEqual([
      "complete",
      "missed",
      "today",
      "future",
    ]);
    expect(progress.daysCompleted).toBe(1);
    expect(progress.dayNumber).toBe(3);
    expect(progress.active).toBe(true);
    expect(progress.finished).toBe(false);
  });

  it("marks the final day passed as finished and respects early ending", () => {
    const sessions = [
      makeSession({ id: "completed", practice: "sodarshan", date: "2026-01-01", lengthMinutes: 32 }),
      makeSession({ id: "after-end", practice: "sodarshan", date: "2026-01-03", lengthMinutes: 62 }),
    ];
    const finished = getCommitmentProgress(
      makeCommitment({ lengthMinutes: 32, days: 2 }),
      sessions,
      "2026-01-03",
    );
    expect(finished.finished).toBe(true);
    expect(finished.active).toBe(false);
    expect(finished.daysCompleted).toBe(1);
    const ended = getCommitmentProgress(
      makeCommitment({
        lengthMinutes: 32,
        days: 10,
        endedAt: "2026-01-02T18:00:00.000Z",
      }),
      sessions,
      "2026-01-03",
    );
    expect(ended.finished).toBe(true);
    expect(ended.active).toBe(false);
    expect(ended.daysCompleted).toBe(1);
  });

  it.each([
    [16, ["0:00", "0:03", "0:27", "16 min", "16:27", "3 min", "19:27"]],
    [32, ["0:00", "0:03", "0:27", "32 min", "32:27", "3 min", "35:27"]],
    [62, ["0:00", "0:03", "0:27", "62 min", "62:27", "3 min", "65:27"]],
  ] as const)("computes timetable offsets for %i minutes", (length, expected) => {
    expect(getSodarshanTimetable(length).map((row) => row.time)).toEqual(expected);
  });
});

describe("mandala statuses", () => {
  it.each([
    ["perfect", ["morning", "evening", "isha"]],
    ["both-shambhavi", ["morning", "evening"]],
    ["ms-isha", ["morning", "isha"]],
    ["es-isha", ["evening", "isha"]],
    ["ms-only", ["morning"]],
    ["es-only", ["evening"]],
    ["isha-only", ["isha"]],
  ] as const)("returns %s", (status, activities) => {
    const sessions: Session[] = activities.map((activity, index) =>
      makeSession({
        id: `${status}-${index}`,
        practice: activity === "isha" ? "isha" : "shambhavi",
        sessionType: activity === "isha" ? "daily" : activity,
      }),
    );
    expect(getDayStatus("2026-01-15", sessions)).toBe(status);
    expect(getDayStatus("2026-01-15", [])).toBe("empty");
  });

  it("ignores deleted sessions when assigning a circle status", () => {
    const deleted = makeSession({ deletedAt: "2026-01-16T02:15:00.000Z" });
    expect(getDayStatus("2026-01-15", [deleted])).toBe("empty");
  });
});

describe("CSV and duplicate rules", () => {
  it("escapes quotes, commas, and line breaks in CSV fields", () => {
    expect(escapeCsvField('one, "two"\nthree')).toBe('"one, ""two""\nthree"');
    const session = makeSession({ notes: 'comma, quote" and\nline' });
    expect(buildCsv([session], "shambhavi")).toContain('"comma, quote"" and\nline"');
  });

  it("excludes deleted sessions from exports", () => {
    const deleted = makeSession({ deletedAt: "2026-01-16T02:15:00.000Z" });
    expect(buildCsv([deleted], "all")).toBe("Type,Date,Time,Details,Notes\r\n");
  });

  it("escapes notes in the Sodarshan CSV export", () => {
    const session = makeSession({
      id: "sodarshan-csv",
      practice: "sodarshan",
      lengthMinutes: 32,
      source: "manual",
      notes: 'pumps, "steady"\nrelease',
    });
    const csv = buildCsv([session], "sodarshan");
    expect(csv).toContain("Date,Time,Length (minutes),Source,Notes\r\n");
    expect(csv).toContain('32,manual,"pumps, ""steady""\nrelease"\r\n');
  });

  it("rejects a second active Shambhavi session of the same type and date", () => {
    const session = makeSession({ id: "existing" });
    expect(hasShambhaviDuplicate([session], session.date, "morning")).toBe(true);
    expect(hasShambhaviDuplicate([session], session.date, "morning", session.id)).toBe(false);
    expect(hasShambhaviDuplicate(
      [session, { ...session, deletedAt: "2026-01-16T02:15:00.000Z" }],
      session.date,
      "morning",
    )).toBe(true);
    expect(hasShambhaviDuplicate([], session.date, "morning")).toBe(false);
  });
});

/** Builds unique local practice dates so cycle math uses the requested day count. */
function sessionsForDays(count: number): Session[] {
  const start = new Date(2025, 0, 1);
  return Array.from({ length: count }, (_unused, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const localDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return makeSession({ id: `day-${index}`, date: localDate, datetime: `${localDate}T06:00` });
  });
}
