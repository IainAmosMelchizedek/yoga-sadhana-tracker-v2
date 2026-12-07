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
import { activeSessions, calculateJourneyStats, calculateStreak } from "../src/domain/stats";
import type { Session } from "../src/domain/types";
import { makeSession } from "./helpers";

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
