import { describe, expect, it } from "vitest";
import { buildCsv } from "../src/domain/csv";
import { getCurrentCycleDates, getDayStatus } from "../src/domain/mandala";
import { activeSessions, calculateJourneyStats, calculateStreak } from "../src/domain/stats";
import { LocalStorageRepository } from "../src/storage/LocalStorageRepository";
import { parseSessionDocument } from "../src/storage/validation";
import { MemoryStorage, makeDocument, makeSession } from "./helpers";

describe("versioned local repository", () => {
  it("soft-deletes records and excludes them from lists, stats, streaks, exports, and mandala", () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageRepository(storage);
    repository.add(makeSession({ id: "keep", date: "2026-01-15", sessionType: "morning" }));
    repository.add(makeSession({
      id: "remove",
      practice: "isha",
      date: "2026-01-15",
      datetime: "2026-01-15T12:00",
      sessionType: "daily",
      version: "",
      duration: "15 minutes",
    }));

    const tombstone = repository.remove("remove");

    expect(tombstone.deletedAt).not.toBeNull();
    expect(repository.list().map((session) => session.id)).toEqual(["keep"]);
    expect(activeSessions(repository.exportAll().sessions)).toHaveLength(1);
    expect(calculateJourneyStats(repository.list()).practiceDays).toBe(1);
    expect(calculateStreak(repository.list(), "isha", new Date(2026, 0, 15))).toBe(0);
    expect(buildCsv(repository.exportAll().sessions, "all")).not.toContain("remove");
    expect(getCurrentCycleDates(repository.exportAll().sessions)).toEqual(["2026-01-15"]);
    expect(getDayStatus("2026-01-15", repository.exportAll().sessions)).toBe("ms-only");
    expect(JSON.parse(storage.getItem("yogaSadhanaV2:data") ?? "{}").sessions)
      .toHaveLength(2);
  });

  it("round-trips full backup documents, including soft-deleted records", () => {
    const document = makeDocument([
      makeSession({ id: "active" }),
      makeSession({ id: "deleted", deletedAt: "2026-01-16T02:15:00.000Z" }),
    ]);
    const source = new LocalStorageRepository(new MemoryStorage());
    source.importAll(document);
    const backup = source.exportAll();
    const restored = new LocalStorageRepository(new MemoryStorage());
    expect(restored.importAll(JSON.parse(JSON.stringify(backup)))).toEqual(backup);
  });

  it("rejects an invalid backup without replacing existing data", () => {
    const repository = new LocalStorageRepository(new MemoryStorage());
    repository.add(makeSession({ id: "existing" }));
    expect(() => repository.importAll({ schemaVersion: 2, sessions: [] }))
      .toThrow("Backup schema is not supported.");
    expect(() => parseSessionDocument({
      schemaVersion: 1,
      sessions: [{ ...makeSession(), date: "not-a-date" }],
    })).toThrow("Backup contains an invalid session record.");
    expect(repository.list().map((session) => session.id)).toEqual(["existing"]);
  });
});
