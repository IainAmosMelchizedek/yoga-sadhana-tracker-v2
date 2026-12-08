import { describe, expect, it } from "vitest";
import { buildCsv } from "../src/domain/csv";
import { getCurrentCycleDates, getDayStatus } from "../src/domain/mandala";
import { activeSessions, calculateJourneyStats, calculateStreak } from "../src/domain/stats";
import { LocalStorageRepository } from "../src/storage/LocalStorageRepository";
import { parseSessionDocument } from "../src/storage/validation";
import { MemoryStorage, makeCommitment, makeDocument, makeSession } from "./helpers";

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

  it("restores both v1 and v2 backups, migrating v1 sessions unchanged", () => {
    const saved = makeSession({ id: "v1-session" });
    const repository = new LocalStorageRepository(new MemoryStorage());
    expect(repository.importAll({ schemaVersion: 1, sessions: [saved] })).toEqual({
      schemaVersion: 2,
      sessions: [saved],
      commitments: [],
    });
    const commitment = makeCommitment({ id: "v2-commitment" });
    expect(repository.importAll({
      schemaVersion: 2,
      sessions: [saved],
      commitments: [commitment],
    })).toEqual({
      schemaVersion: 2,
      sessions: [saved],
      commitments: [commitment],
    });
  });

  it("rejects an invalid backup without replacing existing data", () => {
    const repository = new LocalStorageRepository(new MemoryStorage());
    repository.add(makeSession({ id: "existing" }));
    expect(() => repository.importAll({ schemaVersion: 3, sessions: [], commitments: [] }))
      .toThrow("Backup schema is not supported.");
    expect(() => repository.importAll({
      schemaVersion: 2,
      sessions: [],
      commitments: [{ ...makeCommitment(), days: 0 }],
    })).toThrow("Backup contains an invalid commitment record.");
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    expect(() => repository.importAll({
      schemaVersion: 2,
      sessions: [],
      commitments: [
        makeCommitment({ id: "active-a", startDate: today }),
        makeCommitment({ id: "active-b", startDate: today }),
      ],
    })).toThrow("Backup contains more than one active commitment.");
    expect(() => parseSessionDocument({
      schemaVersion: 1,
      sessions: [{ ...makeSession(), date: "not-a-date" }],
    })).toThrow("Backup contains an invalid session record.");
    expect(repository.list().map((session) => session.id)).toEqual(["existing"]);
  });

  it("allows multiple Sodarshan sessions on one date and enforces one active commitment", () => {
    const repository = new LocalStorageRepository(new MemoryStorage());
    repository.add(makeSession({ id: "sodarshan-a", practice: "sodarshan", date: "2026-01-15" }));
    repository.add(makeSession({ id: "sodarshan-b", practice: "sodarshan", date: "2026-01-15" }));
    expect(repository.list()).toHaveLength(2);

    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    repository.addCommitment(makeCommitment({ startDate: date }));
    expect(() => repository.addCommitment(makeCommitment({ id: "second", startDate: date })))
      .toThrow("A Sodarshan commitment is already active.");
    const active = repository.listCommitments()[0];
    expect(repository.endCommitment(active.id).endedAt).not.toBeNull();
    repository.addCommitment(makeCommitment({ id: "next", startDate: date }));
    expect(repository.listCommitments()).toHaveLength(2);
  });
});
