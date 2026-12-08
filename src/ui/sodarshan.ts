import {
  getSodarshanTimetable,
  SODARSHAN_GUIDE_TITLE,
  SODARSHAN_PRACTICE_GUIDE,
  SODARSHAN_TIMETABLE_HEADERS,
} from "../content/sodarshan";
import {
  calculateSodarshanStats,
  getCommitmentProgress,
  getSodarshanProgression,
  isCommitmentActive,
} from "../domain/sodarshan";
import type { Commitment, Session } from "../domain/types";
import { byId } from "./dom";

/**
 * Renders Sodarshan-only counts and progression dates.
 * @param sessions Active and deleted records to analyze.
 * @param now Current device-local time.
 * @returns Nothing.
 */
export function renderSodarshanStats(sessions: readonly Session[], now: Date): void {
  const stats = calculateSodarshanStats(sessions, now);
  byId("sodarshan-streak").textContent = String(stats.streak);
  byId("sodarshan-total-sessions").textContent = String(stats.totalSessions);
  byId("sodarshan-total-minutes").textContent = String(stats.totalMinutes);
  byId("sodarshan-last-date").textContent = stats.lastDate ?? "Not yet";
  byId("sodarshan-count-16").textContent = String(stats.counts[16]);
  byId("sodarshan-count-32").textContent = String(stats.counts[32]);
  byId("sodarshan-count-62").textContent = String(stats.counts[62]);

  const progression = byId("sodarshan-progression");
  progression.replaceChildren();
  for (const step of getSodarshanProgression(sessions)) {
    const card = document.createElement("article");
    card.className = `progression-step${step.reached ? " reached" : " muted"}`;
    const heading = document.createElement("h4");
    heading.textContent = `${step.lengthMinutes} minutes`;
    const count = document.createElement("p");
    count.textContent = `${step.sessions} sessions`;
    const first = document.createElement("p");
    first.textContent = `First: ${step.firstDate ?? "Not yet"}`;
    const last = document.createElement("p");
    last.textContent = `Most recent: ${step.lastDate ?? "Not yet"}`;
    card.append(heading, count, first, last);
    progression.append(card);
  }
}

/**
 * Renders the selected-length timetable and the exact practice guide content.
 * @param lengthMinutes Selected guided-practice length.
 * @returns Nothing.
 */
export function renderSodarshanGuide(lengthMinutes: 16 | 32 | 62): void {
  byId("sodarshan-how-practice-summary").textContent = SODARSHAN_GUIDE_TITLE;
  const tableWrapper = byId("sodarshan-timetable");
  const table = document.createElement("table");
  table.className = "sodarshan-timetable-table";
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const label of SODARSHAN_TIMETABLE_HEADERS) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    headerRow.append(cell);
  }
  head.append(headerRow);
  const body = document.createElement("tbody");
  for (const row of getSodarshanTimetable(lengthMinutes)) {
    const tableRow = document.createElement("tr");
    for (const value of [row.what, row.sound, row.time]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      tableRow.append(cell);
    }
    body.append(tableRow);
  }
  table.append(head, body);
  tableWrapper.replaceChildren(table);

  const guide = byId("sodarshan-guide");
  guide.replaceChildren();
  for (const section of SODARSHAN_PRACTICE_GUIDE) {
    const article = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = section.heading;
    article.append(heading);
    if (section.steps) appendSteps(article, section.steps, section.ordered ?? false);
    for (const group of section.groups ?? []) {
      const groupHeading = document.createElement("h4");
      groupHeading.textContent = group.heading;
      article.append(groupHeading);
      appendSteps(article, group.steps, group.ordered ?? false);
      if (group.footer) {
        const footer = document.createElement("p");
        footer.textContent = group.footer;
        article.append(footer);
      }
    }
    if (section.footer) {
      const footer = document.createElement("p");
      footer.textContent = section.footer;
      article.append(footer);
    }
    guide.append(article);
  }
}

/**
 * Renders the current or most recently finished commitment and commitment history.
 * @param commitments Active and completed commitment records.
 * @param sessions Active and deleted practice sessions.
 * @param today Current local YYYY-MM-DD date.
 * @returns Nothing.
 */
export function renderCommitments(
  commitments: readonly Commitment[],
  sessions: readonly Session[],
  today: string,
): void {
  const featured = byId("commitment-featured");
  featured.replaceChildren();
  const active = commitments.find((commitment) => isCommitmentActive(commitment, today));
  const latest = [...commitments]
    .filter((commitment) => commitment.deletedAt === null)
    .sort((first, second) =>
      second.startDate.localeCompare(first.startDate) ||
      second.createdAt.localeCompare(first.createdAt),
    )[0];
  const displayed = active ?? (latest &&
    getCommitmentProgress(latest, sessions, today).finished ? latest : undefined);
  const startButton = byId<HTMLButtonElement>("show-commitment-form");
  startButton.hidden = active !== undefined;
  startButton.textContent = latest && getCommitmentProgress(latest, sessions, today).finished
    ? "Start a new commitment"
    : "Start a commitment";
  if (displayed) {
    const progress = getCommitmentProgress(displayed, sessions, today);
    appendCommitmentSummary(featured, displayed, progress);
    if (progress.active) {
      const end = document.createElement("button");
      end.type = "button";
      end.className = "button secondary";
      end.textContent = "End commitment";
      end.dataset.endCommitmentId = displayed.id;
      featured.append(end);
    }
  }

  const past = byId("past-commitments");
  past.replaceChildren();
  const completed = commitments
    .filter((commitment) =>
      commitment.deletedAt === null &&
      getCommitmentProgress(commitment, sessions, today).finished,
    )
    .sort((first, second) =>
      second.startDate.localeCompare(first.startDate) ||
      second.createdAt.localeCompare(first.createdAt),
    );
  if (completed.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No past commitments.";
    past.append(empty);
    return;
  }
  for (const commitment of completed) {
    const progress = getCommitmentProgress(commitment, sessions, today);
    const line = document.createElement("p");
    line.className = "past-commitment-line";
    line.textContent =
      `${commitment.lengthMinutes} min · ${commitment.days} days · starts ${commitment.startDate} · ${progress.daysCompleted} of ${commitment.days} days completed`;
    past.append(line);
  }
}

/**
 * Appends exact numbered or bulleted steps to a guide section.
 * @param parent Destination element.
 * @param steps Text entries to render.
 * @param ordered Whether to use numeric list markers.
 * @returns Nothing.
 */
function appendSteps(parent: HTMLElement, steps: string[], ordered: boolean): void {
  const list = document.createElement(ordered ? "ol" : "ul");
  for (const text of steps) {
    const item = document.createElement("li");
    item.textContent = text;
    list.append(item);
  }
  parent.append(list);
}

/**
 * Appends the commitment summary and one status circle for every scheduled day.
 * @param parent Destination element.
 * @param commitment Commitment being rendered.
 * @param progress Derived day state and results.
 * @returns Nothing.
 */
function appendCommitmentSummary(
  parent: HTMLElement,
  commitment: Commitment,
  progress: ReturnType<typeof getCommitmentProgress>,
): void {
  const summary = document.createElement("p");
  const state = progress.active
    ? `Day ${progress.dayNumber} of ${commitment.days}`
    : commitment.endedAt
      ? "Ended early"
      : "Finished";
  summary.textContent =
    `${commitment.lengthMinutes} minutes for ${commitment.days} days · Starts ${commitment.startDate} · ${state} · ${progress.daysCompleted} days completed`;
  parent.append(summary);
  const grid = document.createElement("div");
  grid.className = "commitment-grid";
  grid.setAttribute("aria-label", `${commitment.days}-day commitment`);
  progress.days.forEach((day, index) => {
    const circle = document.createElement("span");
    circle.className = `commitment-day ${day.state}`;
    circle.setAttribute("aria-label", `Day ${index + 1}, ${day.date}: ${day.state}`);
    circle.title = `${index + 1}: ${day.date} — ${day.state}`;
    grid.append(circle);
  });
  parent.append(grid);
}
