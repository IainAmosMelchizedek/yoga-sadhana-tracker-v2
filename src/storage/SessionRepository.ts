import type { Commitment, Session, SessionChanges, SessionDocument } from "../domain/types";

/**
 * Storage boundary used by the UI. A future server-backed implementation plugs in here
 * to load and persist session records without coupling screens to browser storage.
 */
export interface SessionRepository {
  /**
   * Lists active sessions while retaining tombstones internally for future sync.
   * @returns Active session records.
   */
  list(): Session[];
  /**
   * Adds a session and persists it in the versioned document.
   * @param session New session record.
   * @returns Nothing.
   */
  add(session: Session): void;
  /**
   * Applies session field changes and updates the modification timestamp.
   * @param id Identifier of the active session to update.
   * @param changes Editable session fields.
   * @returns The updated session.
   */
  update(id: string, changes: SessionChanges): Session;
  /**
   * Soft-deletes a record so a future sync can propagate its tombstone.
   * @param id Identifier of the active session to remove.
   * @returns The session with deletion metadata.
   */
  remove(id: string): Session;
  /**
   * Lists commitments that have not been soft-deleted.
   * @returns Commitment records.
   */
  listCommitments(): Commitment[];
  /**
   * Adds a commitment while allowing only one unended commitment at a time.
   * @param commitment New commitment.
   * @returns Nothing.
   */
  addCommitment(commitment: Commitment): void;
  /**
   * Ends an active commitment early.
   * @param id Identifier of the commitment.
   * @returns The ended commitment.
   */
  endCommitment(id: string): Commitment;
  /**
   * Exports the complete versioned document for backup.
   * @returns The schema-versioned document, including tombstones.
   */
  exportAll(): SessionDocument;
  /**
   * Validates and replaces records from a versioned backup document.
   * @param document Untrusted backup document.
   * @returns The validated replacement document.
   */
  importAll(document: unknown): SessionDocument;
}
