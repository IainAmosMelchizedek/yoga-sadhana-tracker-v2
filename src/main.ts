import "./styles/main.css";
import { LocalStorageRepository } from "./storage/LocalStorageRepository";
import { NoSync } from "./sync/NoSync";
import { TrackerApp } from "./ui/app";

/**
 * Starts the app with its local-only storage and placeholder sync provider.
 * @returns Nothing.
 */
function startApplication(): void {
  const repository = new LocalStorageRepository();
  const sync = new NoSync();
  new TrackerApp(repository, sync).start();
}

startApplication();
