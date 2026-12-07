import type { SyncProvider } from "./SyncProvider";
import type { Session } from "../domain/types";

/**
 * Default provider used until a server-backed synchronization service is configured.
 * @returns A provider that reports disabled sync and never contacts a server.
 */
export class NoSync implements SyncProvider {
  /**
   * Does nothing because this provider has no remote endpoint.
   * @param _changes Local changes that a future provider would push.
   * @returns A resolved promise.
   */
  async push(_changes: readonly Session[]): Promise<void> {}

  /**
   * Returns no remote records and preserves the supplied cursor.
   * @param since Cursor from which a future provider would fetch.
   * @returns An empty page and the unchanged cursor.
   */
  async pull(since: string | null): Promise<{ sessions: Session[]; cursor: string | null }> {
    return { sessions: [], cursor: since };
  }

  /**
   * Describes the intentionally inactive synchronization provider.
   * @returns The provider status string.
   */
  status(): string {
    return "sync not configured";
  }
}
