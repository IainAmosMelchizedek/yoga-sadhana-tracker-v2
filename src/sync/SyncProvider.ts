import type { Session } from "../domain/types";

/**
 * Future server-backed synchronization boundary. A real provider plugs in here so
 * screens continue using repositories while sync transports changes and cursors.
 * `push` will upload modified session records and deletion tombstones; commitments
 * will sync the same way as sessions in the future. `pull` will retrieve remote
 * changes after the supplied cursor; `status` will report service availability.
 */
export interface SyncProvider {
  /**
   * Pushes locally changed records, including deletion tombstones, to the server.
   * @param changes Records changed since the provider's last successful push.
   * @returns Promise resolved when the remote write completes.
   */
  push(changes: readonly Session[]): Promise<void>;
  /**
   * Pulls server changes after a cursor and returns the next cursor.
   * @param since Previous remote cursor, or null for an initial pull.
   * @returns Remote sessions and the cursor for the next pull.
   */
  pull(since: string | null): Promise<{ sessions: Session[]; cursor: string | null }>;
  /**
   * Reports whether synchronization is configured and available.
   * @returns Human-readable sync availability status.
   */
  status(): string;
}
