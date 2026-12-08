import { describe, expect, it } from "vitest";
import { loadOrMigrate, STORAGE_KEYS } from "../src/storage/migration";
import { makeSession, MemoryStorage } from "./helpers";

describe("prototype migration", () => {
  it("drops demo IDs only inside the seeded date range and retains real and out-of-range records", () => {
    const shambhavi = Array.from({ length: 80 }, (_unused, index) => ({
      id: index + 1,
      date: "2025-11-16",
      datetime: "2025-11-16T06:00",
      timestamp: "2025-11-16T11:00:00.000Z",
      sessionType: index % 2 === 0 ? "morning" : "evening",
      version: "full",
      notes: "",
    }));
    const isha = Array.from({ length: 40 }, (_unused, index) => ({
      id: index + 1,
      date: "2025-12-01",
      datetime: "2025-12-01T12:00",
      timestamp: "2025-12-01T17:00:00.000Z",
      duration: "15 minutes",
      notes: "",
    }));
    shambhavi.push({
      id: 1_700_000_000_000,
      date: "2025-11-16",
      datetime: "2025-11-16T21:15",
      timestamp: "2025-11-17T02:15:00.000Z",
      sessionType: "evening",
      version: "core",
      notes: "real",
    });
    shambhavi.push({
      id: 7,
      date: "2025-12-27",
      datetime: "2025-12-27T06:00",
      timestamp: "2025-12-27T11:00:00.000Z",
      sessionType: "morning",
      version: "full",
      notes: "outside window",
    });
    const oldShambhavi = JSON.stringify(shambhavi);
    const oldIsha = JSON.stringify(isha);
    const storage = new MemoryStorage({
      [STORAGE_KEYS.oldShambhavi]: oldShambhavi,
      [STORAGE_KEYS.oldIsha]: oldIsha,
    });

    const migrated = loadOrMigrate(storage, new Date("2026-01-01T00:00:00.000Z"));

    expect(migrated.sessions).toHaveLength(2);
    expect(migrated.sessions.map((session) => session.id)).toEqual([
      "1700000000000",
      "7",
    ]);
    expect(migrated.sessions[0].date).toBe("2025-11-16");
    expect(migrated.sessions[0].datetime).toBe("2025-11-16T21:15");
    expect(migrated.sessions[0].practice).toBe("shambhavi");
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.commitments).toEqual([]);
    expect(storage.getItem(STORAGE_KEYS.oldShambhavi)).toBe(oldShambhavi);
    expect(storage.getItem(STORAGE_KEYS.oldIsha)).toBe(oldIsha);
    expect(storage.getItem(STORAGE_KEYS.migrated)).toBe("true");
  });

  it("starts empty when legacy keys are missing and records the one-time flag", () => {
    const storage = new MemoryStorage();
    expect(loadOrMigrate(storage).sessions).toEqual([]);
    expect(storage.getItem(STORAGE_KEYS.migrated)).toBe("true");
  });

  it("starts empty for invalid legacy JSON without throwing or changing old values", () => {
    const broken = "{not valid json";
    const storage = new MemoryStorage({
      [STORAGE_KEYS.oldShambhavi]: broken,
      [STORAGE_KEYS.oldIsha]: "[]",
    });
    expect(() => loadOrMigrate(storage)).not.toThrow();
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.document) ?? "{}").sessions).toEqual([]);
    expect(storage.getItem(STORAGE_KEYS.oldShambhavi)).toBe(broken);
  });

  it("does not re-import legacy records once the migrated flag is set", () => {
    const storage = new MemoryStorage({
      [STORAGE_KEYS.migrated]: "true",
      [STORAGE_KEYS.oldShambhavi]: JSON.stringify([{
        id: 1_700_000_000_000,
        date: "2025-11-16",
        datetime: "2025-11-16T06:00",
      }]),
    });
    expect(loadOrMigrate(storage).sessions).toEqual([]);
  });

  it("migrates schema v1 on first open without changing any saved session fields", () => {
    const saved = makeSession({ id: "saved-v1" });
    const storage = new MemoryStorage({
      [STORAGE_KEYS.document]: JSON.stringify({ schemaVersion: 1, sessions: [saved] }),
    });
    const migrated = loadOrMigrate(storage, new Date("2026-01-20T12:00:00.000Z"));
    expect(migrated).toEqual({ schemaVersion: 2, sessions: [saved], commitments: [] });
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.document) ?? "{}")).toEqual(migrated);
  });
});
