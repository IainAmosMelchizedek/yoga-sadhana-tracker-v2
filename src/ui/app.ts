import { buildCsv } from "../domain/csv";
import { localDateString, localDateTimeString } from "../domain/dates";
import { hasShambhaviDuplicate } from "../domain/duplicates";
import { calculateStreak } from "../domain/stats";
import type { Commitment, Practice, Session, SessionChanges } from "../domain/types";
import type { SessionRepository } from "../storage/SessionRepository";
import { parseSessionDocument } from "../storage/validation";
import type { SyncProvider } from "../sync/SyncProvider";
import { byId } from "./dom";
import { renderDashboard } from "./dashboard";
import { renderRecentSessions } from "./sessions";
import { renderCommitments, renderSodarshanGuide, renderSodarshanStats } from "./sodarshan";

/**
 * Coordinates tab controls, session forms, audio logging, and backups.
 * @param repository Storage boundary used for all session operations.
 * @param _sync Reserved sync boundary; sync remains intentionally absent from the UI.
 */
export class TrackerApp {
  private shambhaviGuidedActive = false;
  private shambhaviGuidedType: "morning" | "evening" = "morning";
  private shambhaviGuidedVersion: "full" | "core" = "full";
  private ishaGuidedActive = false;
  private sodarshanGuidedActive = false;
  private sodarshanGuidedLength: 16 | 32 | 62 = 16;
  private selectedSodarshanLength: 16 | 32 | 62 = 16;

  /**
   * Receives only repository and sync interfaces so the UI is storage-provider independent.
   * @param repository Active session repository.
   * @param _sync Future sync provider, unused until sync controls are designed.
   * @returns A tracker application controller.
   */
  constructor(
    private readonly repository: SessionRepository,
    _sync: SyncProvider,
  ) {}

  /**
   * Registers all interaction handlers and paints the initial persisted state.
   * @returns Nothing.
   */
  start(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>(".nav-tab")) {
      button.addEventListener("click", this.handleTabClick);
    }
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-record]")) {
      button.addEventListener("click", this.handleRecordClick);
    }
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-cancel]")) {
      button.addEventListener("click", this.handleCancelClick);
    }
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-export]")) {
      button.addEventListener("click", this.handleExportClick);
    }
    byId<HTMLButtonElement>("record-isha").addEventListener("click", this.openIshaForm);
    byId<HTMLButtonElement>("record-sodarshan").addEventListener("click", this.openSodarshanForm);
    byId<HTMLFormElement>("shambhavi-form").addEventListener("submit", this.saveShambhavi);
    byId<HTMLFormElement>("isha-form").addEventListener("submit", this.saveIsha);
    byId<HTMLFormElement>("sodarshan-form").addEventListener("submit", this.saveSodarshan);
    byId<HTMLFormElement>("edit-form").addEventListener("submit", this.saveEdit);
    byId<HTMLButtonElement>("close-edit").addEventListener("click", this.closeEdit);
    byId<HTMLButtonElement>("start-guided-btn").addEventListener("click", this.startShambhaviGuided);
    byId<HTMLButtonElement>("start-isha-guided-btn").addEventListener("click", this.startIshaGuided);
    byId<HTMLAudioElement>("shambhavi-audio").addEventListener("ended", this.finishShambhaviGuided);
    byId<HTMLAudioElement>("isha-audio").addEventListener("ended", this.finishIshaGuided);
    byId<HTMLAudioElement>("sodarshan-audio").addEventListener("ended", this.finishSodarshanGuided);
    for (const button of document.querySelectorAll<HTMLButtonElement>("[data-sodarshan-length]")) {
      button.addEventListener("click", this.startSodarshanGuided);
    }
    this.setupAudioStatus("shambhavi-audio");
    this.setupAudioStatus("isha-audio");
    this.setupAudioStatus("sodarshan-audio");
    byId<HTMLDivElement>("shambhavi-session-list").addEventListener("click", this.handleSessionAction);
    byId<HTMLDivElement>("isha-session-list").addEventListener("click", this.handleSessionAction);
    byId<HTMLDivElement>("sodarshan-session-list").addEventListener("click", this.handleSessionAction);
    byId<HTMLButtonElement>("show-commitment-form").addEventListener("click", this.showCommitmentForm);
    byId<HTMLSelectElement>("commitment-days").addEventListener("change", this.toggleCustomDays);
    byId<HTMLFormElement>("commitment-form").addEventListener("submit", this.saveCommitment);
    byId<HTMLDivElement>("commitment-featured").addEventListener("click", this.handleCommitmentAction);
    renderSodarshanGuide(this.selectedSodarshanLength);
    byId<HTMLButtonElement>("download-backup").addEventListener("click", this.downloadBackup);
    byId<HTMLInputElement>("restore-backup").addEventListener("change", this.restoreBackup);
    this.refresh();
  }

  /**
   * Switches the active screen and keeps tab accessibility state synchronized.
   * @param event Click event from a navigation tab.
   * @returns Nothing.
   */
  private handleTabClick = (event: Event): void => {
    const button = event.currentTarget as HTMLButtonElement;
    const tabId = button.dataset.tab;
    if (!tabId) return;
    for (const tab of document.querySelectorAll<HTMLButtonElement>(".nav-tab")) {
      const active = tab === button;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    }
    for (const panel of document.querySelectorAll<HTMLElement>(".tab-panel")) {
      const active = panel.id === tabId;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    }
  };

  /**
   * Opens the correct Shambhavi form with the current local date and time.
   * @param event Click event from a morning or evening record button.
   * @returns Nothing.
   */
  private handleRecordClick = (event: Event): void => {
    const button = event.currentTarget as HTMLButtonElement;
    const type = button.dataset.record;
    if (type !== "morning" && type !== "evening") return;
    byId<HTMLInputElement>("shambhavi-session-type").value =
      type === "morning" ? "Morning Practice (MS)" : "Evening Practice (ES)";
    byId<HTMLInputElement>("shambhavi-datetime").value = localDateTimeString(new Date());
    byId<HTMLFormElement>("shambhavi-form").hidden = false;
    byId<HTMLFormElement>("shambhavi-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  /**
   * Opens the Isha form with a local datetime and fixed duration.
   * @returns Nothing.
   */
  private openIshaForm = (): void => {
    byId<HTMLInputElement>("isha-datetime").value = localDateTimeString(new Date());
    byId<HTMLInputElement>("isha-duration").value = "15 minutes";
    byId<HTMLFormElement>("isha-form").hidden = false;
    byId<HTMLFormElement>("isha-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  /**
   * Opens the manual Sodarshan form with its default length and local current time.
   * @returns Nothing.
   */
  private openSodarshanForm = (): void => {
    byId<HTMLSelectElement>("sodarshan-length").value = "16";
    byId<HTMLInputElement>("sodarshan-datetime").value = localDateTimeString(new Date());
    byId<HTMLFormElement>("sodarshan-form").hidden = false;
    byId<HTMLFormElement>("sodarshan-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  /**
   * Hides manual forms without discarding entered values.
   * @returns Nothing.
   */
  private handleCancelClick = (): void => {
    byId<HTMLFormElement>("shambhavi-form").hidden = true;
    byId<HTMLFormElement>("isha-form").hidden = true;
    byId<HTMLFormElement>("sodarshan-form").hidden = true;
    byId<HTMLFormElement>("commitment-form").hidden = true;
  };

  /**
   * Validates and stores a manual Shambhavi session.
   * @param event Form submission event.
   * @returns Nothing.
   */
  private saveShambhavi = (event: SubmitEvent): void => {
    event.preventDefault();
    const datetime = byId<HTMLInputElement>("shambhavi-datetime").value;
    const date = datetime.slice(0, 10);
    const sessionType = byId<HTMLInputElement>("shambhavi-session-type").value.includes("Morning")
      ? "morning"
      : "evening";
    const sessions = this.repository.list();
    if (hasShambhaviDuplicate(sessions, date, sessionType)) {
      window.alert("⚠️ Duplicate! Not saved.");
      return;
    }
    const now = new Date();
    const session: Session = {
      id: crypto.randomUUID(),
      practice: "shambhavi",
      date,
      datetime,
      sessionType,
      version: byId<HTMLSelectElement>("shambhavi-version").value,
      duration: "",
      notes: byId<HTMLTextAreaElement>("shambhavi-notes").value,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    };
    if (!this.mutate(() => this.repository.add(session), "Session recorded!")) return;
    byId<HTMLTextAreaElement>("shambhavi-notes").value = "";
    byId<HTMLFormElement>("shambhavi-form").hidden = true;
  };

  /**
   * Validates and stores a manual Isha session with the fixed duration.
   * @param event Form submission event.
   * @returns Nothing.
   */
  private saveIsha = (event: SubmitEvent): void => {
    event.preventDefault();
    const datetime = byId<HTMLInputElement>("isha-datetime").value;
    const now = new Date();
    const session: Session = {
      id: crypto.randomUUID(),
      practice: "isha",
      date: datetime.slice(0, 10),
      datetime,
      sessionType: "daily",
      version: "",
      duration: "15 minutes",
      notes: byId<HTMLTextAreaElement>("isha-notes").value,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    };
    if (!this.mutate(() => this.repository.add(session), "Session recorded!")) return;
    byId<HTMLTextAreaElement>("isha-notes").value = "";
    byId<HTMLFormElement>("isha-form").hidden = true;
  };

  /**
   * Validates and stores a manually entered Sodarshan session.
   * @param event Form submission event.
   * @returns Nothing.
   */
  private saveSodarshan = (event: SubmitEvent): void => {
    event.preventDefault();
    const lengthMinutes = this.readSodarshanLength(
      byId<HTMLSelectElement>("sodarshan-length").value,
    );
    if (!lengthMinutes) return;
    const datetime = byId<HTMLInputElement>("sodarshan-datetime").value;
    const now = new Date();
    const session: Session = {
      id: crypto.randomUUID(),
      practice: "sodarshan",
      lengthMinutes,
      date: datetime.slice(0, 10),
      datetime,
      notes: byId<HTMLTextAreaElement>("sodarshan-notes").value,
      source: "manual",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    };
    if (!this.mutate(() => this.repository.add(session), "Session recorded!")) return;
    byId<HTMLTextAreaElement>("sodarshan-notes").value = "";
    byId<HTMLFormElement>("sodarshan-form").hidden = true;
  };

  /**
   * Opens the edit dialog with values from an active session.
   * @param session Active record to edit.
   * @returns Nothing.
   */
  private openEdit(session: Session): void {
    const shambhavi = session.practice === "shambhavi";
    const sodarshan = session.practice === "sodarshan";
    byId<HTMLInputElement>("edit-id").value = session.id;
    byId<HTMLInputElement>("edit-practice").value = session.practice;
    byId<HTMLInputElement>("edit-datetime").value = session.datetime;
    byId<HTMLInputElement>("edit-duration").value =
      session.practice === "isha" ? session.duration : "";
    byId<HTMLTextAreaElement>("edit-notes").value = session.notes;
    byId<HTMLTextAreaElement>("edit-notes").placeholder = sodarshan
      ? "Example: 12 pumps per round, building to 16 · deep navel pulls · heat at the root, tension in the solar plexus released · colors behind the eyes"
      : "";
    byId<HTMLElement>("edit-session-type-group").hidden = !shambhavi;
    byId<HTMLElement>("edit-version-group").hidden = !shambhavi;
    byId<HTMLElement>("edit-sodarshan-length-group").hidden = !sodarshan;
    byId<HTMLElement>("edit-duration").parentElement!.hidden = sodarshan;
    if (session.practice !== "sodarshan") {
      byId<HTMLSelectElement>("edit-session-type").value = session.sessionType;
      byId<HTMLSelectElement>("edit-version").value = session.version;
    } else {
      byId<HTMLSelectElement>("edit-sodarshan-length").value = String(session.lengthMinutes);
    }
    byId<HTMLHeadingElement>("edit-title").textContent =
      shambhavi ? "Edit Shambhavi Session" :
        sodarshan ? "Edit Sodarshan Session" : "Edit Isha Kriya Session";
    byId<HTMLDialogElement>("edit-dialog").showModal();
  }

  /**
   * Validates edits, including the Shambhavi duplicate rule, and persists the changes.
   * @param event Form submission event.
   * @returns Nothing.
   */
  private saveEdit = (event: SubmitEvent): void => {
    event.preventDefault();
    const id = byId<HTMLInputElement>("edit-id").value;
    const practice = byId<HTMLInputElement>("edit-practice").value as Practice;
    const datetime = byId<HTMLInputElement>("edit-datetime").value;
    const date = datetime.slice(0, 10);
    const current = this.repository.list().find((session) => session.id === id);
    if (!current) {
      window.alert("Session no longer exists.");
      this.closeEdit();
      return;
    }
    const sessionType = practice === "shambhavi"
      ? byId<HTMLSelectElement>("edit-session-type").value
      : current.practice !== "sodarshan" ? current.sessionType : "";
    if (
      practice === "shambhavi" &&
      hasShambhaviDuplicate(this.repository.list(), date, sessionType, id)
    ) {
      window.alert(`⚠️ Cannot save: A ${sessionType} session already exists for ${date}.`);
      return;
    }
    const changes: SessionChanges = {
      date,
      datetime,
      notes: byId<HTMLTextAreaElement>("edit-notes").value,
    };
    if (current.practice === "shambhavi") {
      changes.sessionType = sessionType;
      changes.version = byId<HTMLSelectElement>("edit-version").value;
    } else if (current.practice === "isha") {
      changes.sessionType = current.sessionType;
      changes.version = current.version;
      changes.duration = current.duration;
    } else {
      const lengthMinutes = this.readSodarshanLength(
        byId<HTMLSelectElement>("edit-sodarshan-length").value,
      );
      if (!lengthMinutes) return;
      changes.lengthMinutes = lengthMinutes;
    }
    if (!this.mutate(() => this.repository.update(id, changes), "Session updated!")) return;
    this.closeEdit();
  };

  /**
   * Closes the dialog without changing the selected session.
   * @returns Nothing.
   */
  private closeEdit = (): void => {
    const dialog = byId<HTMLDialogElement>("edit-dialog");
    if (dialog.open) dialog.close();
  };

  /**
   * Routes recent-session edit and delete button clicks to the repository.
   * @param event Delegated click event from a session action.
   * @returns Nothing.
   */
  private handleSessionAction = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const edit = target.closest<HTMLButtonElement>("[data-edit-id]");
    if (edit?.dataset.editId) {
      const session = this.repository.list().find((record) => record.id === edit.dataset.editId);
      if (session) this.openEdit(session);
      return;
    }
    const remove = target.closest<HTMLButtonElement>("[data-delete-id]");
    if (remove?.dataset.deleteId) this.deleteSession(remove.dataset.deleteId);
  };

  /**
   * Confirms a session deletion and stores the syncable soft-delete tombstone.
   * @param id Identifier of the active session to delete.
   * @returns Nothing.
   */
  private deleteSession(id: string): void {
    if (!window.confirm("Delete this session?")) return;
    this.mutate(() => this.repository.remove(id), "Deleted!");
  }

  /**
   * Prepares and plays the selected guided Shambhavi recording.
   * @returns Nothing.
   */
  private startShambhaviGuided = (): void => {
    const selected = document.querySelector<HTMLInputElement>('input[name="practice-type"]:checked');
    const version = selected?.value === "core" ? "core" : "full";
    const audio = byId<HTMLAudioElement>("shambhavi-audio");
    const status = byId<HTMLParagraphElement>("audio-status");
    this.shambhaviGuidedType = new Date().getHours() < 12 ? "morning" : "evening";
    this.shambhaviGuidedVersion = version;
    this.shambhaviGuidedActive = true;
    status.textContent = version === "full"
      ? "Loading Full Practice (~50 min)..."
      : "Loading Core Practice (~32 min)...";
    audio.src = `${import.meta.env.BASE_URL}audio/${version === "full" ? "shambhavi_mahamudra_compressed.mp3" : "shambhavi_core_practice_compressed.mp3"}`;
    audio.load();
    byId<HTMLDivElement>("audio-player-wrapper").classList.add("visible");
    byId<HTMLButtonElement>("start-guided-btn").textContent = "Restart Guided Meditation";
    void audio.play().catch(() => this.playFailed(status));
  };

  /**
   * Prepares and plays the guided Isha recording.
   * @returns Nothing.
   */
  private startIshaGuided = (): void => {
    const audio = byId<HTMLAudioElement>("isha-audio");
    const status = byId<HTMLParagraphElement>("isha-audio-status");
    status.textContent = "Loading Isha Kriya Guided Meditation (~17 min)...";
    audio.src = `${import.meta.env.BASE_URL}audio/isha_kriya_guided.mp3`;
    audio.load();
    this.ishaGuidedActive = true;
    byId<HTMLDivElement>("isha-audio-player-wrapper").classList.add("visible");
    byId<HTMLButtonElement>("start-isha-guided-btn").textContent = "Restart Guided Meditation";
    void audio.play().catch(() => this.playFailed(status));
  };

  /**
   * Selects and starts the matching Sodarshan audio track.
   * @param event Click event from one of the guided length buttons.
   * @returns Nothing.
   */
  private startSodarshanGuided = (event: Event): void => {
    const button = event.currentTarget as HTMLButtonElement;
    const lengthMinutes = this.readSodarshanLength(button.dataset.sodarshanLength ?? "");
    if (!lengthMinutes) return;
    this.selectedSodarshanLength = lengthMinutes;
    this.sodarshanGuidedLength = lengthMinutes;
    this.sodarshanGuidedActive = true;
    renderSodarshanGuide(lengthMinutes);
    for (const candidate of document.querySelectorAll<HTMLButtonElement>("[data-sodarshan-length]")) {
      candidate.textContent = candidate === button
        ? `Restart ${lengthMinutes}-minute practice`
        : `Start ${candidate.dataset.sodarshanLength}-minute practice`;
    }
    const audio = byId<HTMLAudioElement>("sodarshan-audio");
    const status = byId<HTMLParagraphElement>("sodarshan-audio-status");
    status.textContent = `Loading ${lengthMinutes}-minute practice...`;
    audio.src = `${import.meta.env.BASE_URL}audio/sodarshan-${lengthMinutes}-minutes.mp3`;
    audio.load();
    byId<HTMLDivElement>("sodarshan-audio-player-wrapper").classList.add("visible");
    if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `Sodarshan Chakra Kriya — ${lengthMinutes} minutes`,
        artist: "Yoga Sadhana Tracker",
      });
    }
    void audio.play().catch(() => this.playFailed(status));
  };

  /**
   * Completes a guided Shambhavi session after the recording ends.
   * @returns Nothing.
   */
  private finishShambhaviGuided = (): void => {
    if (!this.shambhaviGuidedActive) return;
    const status = byId<HTMLParagraphElement>("audio-status");
    const date = localDateString(new Date());
    if (hasShambhaviDuplicate(this.repository.list(), date, this.shambhaviGuidedType)) {
      status.textContent = `⚠️ ${this.shambhaviGuidedType === "morning" ? "Morning" : "Evening"} already logged. Not duplicated.`;
      status.classList.remove("recording");
      this.shambhaviGuidedActive = false;
      return;
    }
    const label = this.shambhaviGuidedVersion === "full" ? "Full Practice (guided)" : "Core Practice (guided)";
    const now = new Date();
    const datetime = localDateTimeString(now);
    const session: Session = {
      id: crypto.randomUUID(),
      practice: "shambhavi",
      date,
      datetime,
      sessionType: this.shambhaviGuidedType,
      version: this.shambhaviGuidedVersion,
      duration: "",
      notes: `Completed via ${label}`,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    };
    if (!this.mutate(() => this.repository.add(session), "")) return;
    status.textContent = `✓ ${this.capitalize(this.shambhaviGuidedType)} session logged!`;
    status.classList.remove("recording");
    this.shambhaviGuidedActive = false;
  };

  /**
   * Completes a guided Isha session after its recording ends.
   * @returns Nothing.
   */
  private finishIshaGuided = (): void => {
    if (!this.ishaGuidedActive) return;
    const now = new Date();
    const datetime = localDateTimeString(now);
    const session: Session = {
      id: crypto.randomUUID(),
      practice: "isha",
      date: localDateString(now),
      datetime,
      sessionType: "daily",
      version: "",
      duration: "17 minutes",
      notes: "Completed via Isha Kriya Guided Meditation",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    };
    if (!this.mutate(() => this.repository.add(session), "")) return;
    const status = byId<HTMLParagraphElement>("isha-audio-status");
    status.textContent = "✓ Isha Kriya session logged!";
    status.classList.remove("recording");
    this.ishaGuidedActive = false;
  };

  /**
   * Logs one guided Sodarshan session when the selected track ends.
   * @returns Nothing.
   */
  private finishSodarshanGuided = (): void => {
    if (!this.sodarshanGuidedActive) return;
    const now = new Date();
    const datetime = localDateTimeString(now);
    const lengthMinutes = this.sodarshanGuidedLength;
    const session: Session = {
      id: crypto.randomUUID(),
      practice: "sodarshan",
      lengthMinutes,
      date: localDateString(now),
      datetime,
      notes: `Completed via guided practice (${lengthMinutes} min)`,
      source: "guided",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      deletedAt: null,
    };
    if (!this.mutate(() => this.repository.add(session), "")) return;
    this.sodarshanGuidedActive = false;
    const status = byId<HTMLParagraphElement>("sodarshan-audio-status");
    status.textContent = "✓ Sodarshan session logged!";
    status.classList.remove("recording");
  };

  /**
   * Mirrors playback and network errors into the correct accessible audio status.
   * @param audioId ID of the audio element whose events are observed.
   * @returns Nothing.
   */
  private setupAudioStatus(audioId: string): void {
    const audio = byId<HTMLAudioElement>(audioId);
    audio.addEventListener("play", this.handleAudioPlay);
    audio.addEventListener("pause", this.handleAudioPause);
    audio.addEventListener("error", this.handleAudioError);
  }

  /**
   * Shows either the offline-specific hint or a clear online audio-load failure.
   * @param event Media error event from an audio element.
   * @returns Nothing.
   */
  private handleAudioError = (event: Event): void => {
    const audio = event.currentTarget as HTMLAudioElement;
    const statusId = audio.id === "shambhavi-audio"
      ? "audio-status"
      : audio.id === "isha-audio" ? "isha-audio-status" : "sodarshan-audio-status";
    const status = byId<HTMLParagraphElement>(statusId);
    status.textContent = navigator.onLine
      ? "Audio could not be loaded."
      : "Audio needs an internet connection. Connect to the internet and try again.";
    status.classList.remove("recording");
    if (audio.id === "sodarshan-audio") this.sodarshanGuidedActive = false;
  };

  /**
   * Shows the existing in-progress status when either player begins playback.
   * @param event Media play event.
   * @returns Nothing.
   */
  private handleAudioPlay = (event: Event): void => {
    const audio = event.currentTarget as HTMLAudioElement;
    const statusId = audio.id === "shambhavi-audio"
      ? "audio-status"
      : audio.id === "isha-audio" ? "isha-audio-status" : "sodarshan-audio-status";
    const status = byId<HTMLParagraphElement>(statusId);
    status.textContent = "Practice in progress... Session will be logged automatically when complete.";
    status.classList.add("recording");
  };

  /**
   * Shows the existing pause status unless playback has already ended.
   * @param event Media pause event.
   * @returns Nothing.
   */
  private handleAudioPause = (event: Event): void => {
    const audio = event.currentTarget as HTMLAudioElement;
    if (audio.ended) return;
    const statusId = audio.id === "shambhavi-audio"
      ? "audio-status"
      : audio.id === "isha-audio" ? "isha-audio-status" : "sodarshan-audio-status";
    const status = byId<HTMLParagraphElement>(statusId);
    status.textContent = "Paused - Resume to continue";
    status.classList.remove("recording");
  };

  /**
   * Reports the browser play rejection while allowing manual playback controls.
   * @param status Element that receives the user-facing playback message.
   * @returns Nothing.
   */
  private playFailed(status: HTMLElement): void {
    status.textContent = navigator.onLine
      ? "Click play to begin"
      : "Audio needs an internet connection. Connect to the internet and try again.";
    status.classList.remove("recording");
  }

  /**
   * Opens the optional commitment form when no commitment is active.
   * @returns Nothing.
   */
  private showCommitmentForm = (): void => {
    const form = byId<HTMLFormElement>("commitment-form");
    form.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  /**
   * Shows the custom day-count input only when the custom preset is selected.
   * @returns Nothing.
   */
  private toggleCustomDays = (): void => {
    byId<HTMLElement>("custom-commitment-days-group").hidden =
      byId<HTMLSelectElement>("commitment-days").value !== "custom";
  };

  /**
   * Creates a commitment from the selected length and preset or validated custom days.
   * @param event Form submission event.
   * @returns Nothing.
   */
  private saveCommitment = (event: SubmitEvent): void => {
    event.preventDefault();
    const lengthMinutes = this.readSodarshanLength(
      byId<HTMLSelectElement>("commitment-length").value,
    );
    if (!lengthMinutes) return;
    const daysValue = byId<HTMLSelectElement>("commitment-days").value;
    const days = daysValue === "custom"
      ? Number(byId<HTMLInputElement>("custom-commitment-days").value)
      : Number(daysValue);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      window.alert("Commitment days must be a whole number from 1 to 365.");
      return;
    }
    const now = new Date();
    const commitment: Commitment = {
      id: crypto.randomUUID(),
      lengthMinutes,
      days,
      startDate: localDateString(now),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      endedAt: null,
      deletedAt: null,
    };
    try {
      this.repository.addCommitment(commitment);
      this.refresh();
      byId<HTMLFormElement>("commitment-form").hidden = true;
      window.alert("Commitment started!");
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      window.alert(`Unable to save commitment: ${error.message}`);
    }
  };

  /**
   * Confirms and ends the selected commitment early.
   * @param event Delegated click event from the commitment panel.
   * @returns Nothing.
   */
  private handleCommitmentAction = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest<HTMLButtonElement>("[data-end-commitment-id]");
    const id = button?.dataset.endCommitmentId;
    if (!id || !window.confirm("End this commitment early?")) return;
    try {
      this.repository.endCommitment(id);
      this.refresh();
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      window.alert(`Unable to end commitment: ${error.message}`);
    }
  };

  /**
   * Validates a select value against supported Sodarshan track lengths.
   * @param value Candidate length string.
   * @returns A supported length or null after notifying about invalid input.
   */
  private readSodarshanLength(value: string): 16 | 32 | 62 | null {
    if (value === "16") return 16;
    if (value === "32") return 32;
    if (value === "62") return 62;
    window.alert("Choose a valid Sodarshan length.");
    return null;
  }

  /**
   * Starts a CSV download using the existing export columns and escaping rules.
   * @param event Click event from an export button.
   * @returns Nothing.
   */
  private handleExportClick = (event: Event): void => {
    const button = event.currentTarget as HTMLButtonElement;
    const type = button.dataset.export;
    if (type !== "shambhavi" && type !== "isha" && type !== "sodarshan" && type !== "all") return;
    const sessions = this.repository.list();
    const relevant = type === "all"
      ? sessions
      : sessions.filter((session) => session.practice === type);
    if (relevant.length === 0) {
      window.alert("No sessions.");
      return;
    }
    const filename = type === "shambhavi"
      ? "Shambhavi_Sessions"
      : type === "isha" ? "Isha_Kriya_Sessions"
        : type === "sodarshan" ? "Sodarshan_Sessions" : "Yoga_Sadhana_Complete";
    this.download(buildCsv(sessions, type), filename, "text/csv;charset=utf-8;");
  };

  /**
   * Downloads the full versioned backup document as JSON.
   * @returns Nothing.
   */
  private downloadBackup = (): void => {
    const data = JSON.stringify(this.repository.exportAll(), null, 2);
    this.download(data, "Yoga_Sadhana_Backup", "application/json");
    byId<HTMLParagraphElement>("backup-feedback").textContent = "Backup downloaded.";
  };

  /**
   * Confirms, validates, and imports a selected JSON backup file.
   * @param event Change event from the backup file input.
   * @returns Promise resolved when file validation and restore handling finish.
   */
  private restoreBackup = async (event: Event): Promise<void> => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const feedback = byId<HTMLParagraphElement>("backup-feedback");
    if (!window.confirm("Restore this backup? This replaces all current session and commitment data.")) {
      input.value = "";
      return;
    }
    try {
      const document = parseSessionDocument(JSON.parse(await file.text()) as unknown);
      this.repository.importAll(document);
      this.refresh();
      feedback.textContent = "Backup restored.";
    } catch (error) {
      feedback.textContent = `Backup was not restored: ${this.errorMessage(error)}`;
    } finally {
      input.value = "";
    }
  };

  /**
   * Creates a browser download and releases its temporary object URL.
   * @param content Text content to download.
   * @param filename Download name without extension.
   * @param mimeType MIME type used for the blob and extension choice.
   * @returns Nothing.
   */
  private download(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename}_${localDateString(new Date())}.${mimeType.startsWith("application/json") ? "json" : "csv"}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Runs a repository mutation and surfaces storage errors instead of showing false success.
   * @param action Repository mutation to run.
   * @param successMessage Optional success message; empty text suppresses alerts.
   * @returns Whether the mutation and screen refresh succeeded.
   */
  private mutate(action: () => unknown, successMessage: string): boolean {
    try {
      action();
      this.refresh();
      if (successMessage) window.alert(successMessage);
      return true;
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      window.alert(`Unable to save session: ${error.message}`);
      return false;
    }
  }

  /**
   * Re-renders every screen region from the repository's active view.
   * @returns Nothing.
   */
  private refresh(): void {
    const sessions = this.repository.list();
    renderDashboard(sessions);
    byId<HTMLElement>("shambhavi-streak").textContent =
      String(calculateStreak(sessions, "shambhavi"));
    byId<HTMLElement>("isha-streak").textContent =
      String(calculateStreak(sessions, "isha"));
    const today = localDateString(new Date());
    const now = new Date();
    renderSodarshanStats(sessions, now);
    renderCommitments(this.repository.listCommitments(), sessions, today);
    renderRecentSessions("shambhavi", sessions, today);
    renderRecentSessions("isha", sessions, today);
    renderRecentSessions("sodarshan", sessions, today);
  }

  /**
   * Returns a user-readable error message for restore validation failures.
   * @param error Unknown error value.
   * @returns A readable error string.
   */
  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "The file could not be read.";
  }

  /**
   * Capitalizes the first letter of a known practice type for completion feedback.
   * @param value Practice type label.
   * @returns The value with an uppercase first character.
   */
  private capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
}
