import "./styles/main.css";
import { aboutPractice, initiationNotice } from "./content/about";
import { LocalStorageRepository } from "./storage/LocalStorageRepository";
import { NoSync } from "./sync/NoSync";
import { TrackerApp } from "./ui/app";
import { byId } from "./ui/dom";

/**
 * Starts the app with its local-only storage and placeholder sync provider.
 * @returns Nothing.
 */
function startApplication(): void {
  byId("about-practice").innerHTML = aboutPractice;
  byId("initiation-notice").innerHTML = initiationNotice;
  const repository = new LocalStorageRepository();
  const sync = new NoSync();
  new TrackerApp(repository, sync).start();
}

startApplication();
