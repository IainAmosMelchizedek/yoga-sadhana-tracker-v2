import type { Commitment, Session, SessionChanges, SessionDocument } from "../domain/types";
import { isCommitmentActive } from "../domain/sodarshan";
import { localDateString } from "../domain/dates";
import { loadOrMigrate, STORAGE_KEYS, type StorageLike } from "./migration";
import { parseSessionDocument } from "./validation";
import type { SessionRepository } from "./SessionRepository";

/**
 * Stores one schema-versioned session document in this browser.
 * A server-backed implementation can replace this class behind SessionRepository.
 */
export class LocalStorageRepository implements SessionRepository {
  private document: SessionDocument;

  /**
   * Creates the repository and migrates legacy records when no v2 document exists.
   * @param storage Browser storage adapter; defaults to this browser's localStorage.
   * @returns A ready repository with schema-versioned data.
   */
  constructor(private readonly storage: StorageLike = window.localStorage) {
    this.document = loadOrMigrate(storage);
  }

  /**
   * Returns active sessions only, excluding sync tombstones.
   * @returns Active session records.
   */
  list(): Session[] {
    return this.document.sessions.filter((session) => session.deletedAt === null);
  }

  /**
   * Adds a new record and rejects duplicate identifiers.
   * @param session Record to persist.
   * @returns Nothing.
   * @throws Error when the identifier is already present or storage fails.
   */
  add(session: Session): void {
    if (this.document.sessions.some((record) => record.id === session.id)) {
      throw new Error(`Session ID already exists: ${session.id}`);
    }
    const next = {
      ...this.document,
      sessions: [...this.document.sessions, session],
    };
    this.persist(next);
    this.document = next;
  }

  /**
   * Updates an active record and returns its new representation.
   * @param id Identifier of the active record.
   * @param changes Editable fields to apply.
   * @returns The updated record.
   * @throws Error when the record is missing or storage fails.
   */
  update(id: string, changes: SessionChanges): Session {
    const index = this.document.sessions.findIndex(
      (session) => session.id === id && session.deletedAt === null,
    );
    if (index < 0) throw new Error("Session no longer exists.");
    const updated = {
      ...this.document.sessions[index],
      ...changes,
      updatedAt: new Date().toISOString(),
    };
    const sessions = [...this.document.sessions];
    sessions[index] = updated;
    const next = { ...this.document, sessions };
    this.persist(next);
    this.document = next;
    return updated;
  }

  /**
   * Sets deletedAt on an active record instead of removing its sync history.
   * @param id Identifier of the active record.
   * @returns The tombstone record.
   * @throws Error when the record is missing or storage fails.
   */
  remove(id: string): Session {
    // Issue: physically removing rows would erase information needed by future sync.
    // Rule: deletion updates deletedAt and keeps the record in the versioned document.
    // Analysis: normal repository lists and exports filter tombstones separately.
    // Conclusion: persist a timestamped tombstone rather than deleting the record.
    const session = this.document.sessions.find(
      (record) => record.id === id && record.deletedAt === null,
    );
    if (!session) throw new Error("Session no longer exists.");
    const timestamp = new Date().toISOString();
    const deleted = {
      ...session,
      deletedAt: timestamp,
      updatedAt: timestamp,
    };
    const next = {
      ...this.document,
      sessions: this.document.sessions.map(
      (record) => record.id === id ? deleted : record,
      ),
    };
    this.persist(next);
    this.document = next;
    return deleted;
  }

  /**
   * Returns active and completed commitments, excluding soft-deleted records.
   * @returns Active commitment records.
   */
  listCommitments(): Commitment[] {
    return this.document.commitments
      .filter((commitment) => commitment.deletedAt === null)
      .map((commitment) => ({ ...commitment }));
  }

  /**
   * Adds a commitment while enforcing the one-active-commitment rule.
   * @param commitment New commitment to persist.
   * @returns Nothing.
   * @throws Error when another commitment is active or the identifier exists.
   */
  addCommitment(commitment: Commitment): void {
    const today = localDateString(new Date());
    const active = this.document.commitments.some((record) =>
      isCommitmentActive(record, today),
    );
    if (active) throw new Error("A Sodarshan commitment is already active.");
    if (this.document.commitments.some((record) => record.id === commitment.id)) {
      throw new Error(`Commitment ID already exists: ${commitment.id}`);
    }
    const next = {
      ...this.document,
      commitments: [...this.document.commitments, commitment],
    };
    this.persist(next);
    this.document = next;
  }

  /**
   * Sets endedAt on an active commitment without deleting its history.
   * @param id Identifier of the active commitment.
   * @returns The ended commitment.
   * @throws Error when the commitment is missing or storage fails.
   */
  endCommitment(id: string): Commitment {
    const today = localDateString(new Date());
    const commitment = this.document.commitments.find((record) =>
      record.id === id && isCommitmentActive(record, today),
    );
    if (!commitment) throw new Error("Commitment no longer exists.");
    const timestamp = new Date().toISOString();
    const ended = { ...commitment, endedAt: timestamp, updatedAt: timestamp };
    const next = {
      ...this.document,
      commitments: this.document.commitments.map((record) =>
        record.id === id ? ended : record,
      ),
    };
    this.persist(next);
    this.document = next;
    return ended;
  }

  /**
   * Returns a copy of the complete backup document, including deleted records.
   * @returns A detached schema-versioned document.
   */
  exportAll(): SessionDocument {
    return {
      schemaVersion: 2,
      sessions: this.document.sessions.map((session) => ({ ...session })),
      commitments: this.document.commitments.map((commitment) => ({ ...commitment })),
    };
  }

  /**
   * Validates and persists a replacement document before exposing it to the UI.
   * @param input Untrusted imported document.
   * @returns A detached copy of the replacement document.
   * @throws Error for invalid data or storage failures.
   */
  importAll(input: unknown): SessionDocument {
    const document = parseSessionDocument(input);
    this.persist(document);
    this.document = document;
    return this.exportAll();
  }

  /**
   * Writes only the new v2 key; prototype keys remain untouched as migration backups.
   * @param document Complete document to persist.
   * @returns Nothing.
   */
  private persist(document: SessionDocument): void {
    this.storage.setItem(STORAGE_KEYS.migrated, "true");
    this.storage.setItem(STORAGE_KEYS.document, JSON.stringify(document));
  }
}
