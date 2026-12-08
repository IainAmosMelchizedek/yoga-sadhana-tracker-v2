import { localDateTimeFromString } from "../domain/dates";
import type { Practice, Session } from "../domain/types";
import { byId } from "./dom";

/**
 * Renders recent active sessions with DOM text nodes, keeping notes untrusted.
 * @param practice Practice list to render.
 * @param sessions Active and deleted records to filter.
 * @param today Current local date that anchors the three-day window.
 * @returns Nothing.
 */
export function renderRecentSessions(
  practice: Practice,
  sessions: readonly Session[],
  today: string,
): void {
  const listId = practice === "shambhavi"
    ? "shambhavi-session-list"
    : practice === "isha" ? "isha-session-list" : "sodarshan-session-list";
  const list = byId(listId);
  const dates = new Set([today, previousDate(today), twoDaysAgo(today)]);
  const recent = sessions
    .filter((session) => session.deletedAt === null &&
      session.practice === practice && dates.has(session.date))
    .sort((first, second) => second.datetime.localeCompare(first.datetime));
  list.replaceChildren();
  if (recent.length === 0) {
    const empty = document.createElement("p");
    empty.className = "no-sessions-message";
    empty.textContent = "No sessions in the last 3 days";
    list.append(empty);
    return;
  }
  for (const session of recent) list.append(createSessionItem(session));
}

/**
 * Creates one recent-session row using textContent for every user-controlled value.
 * @param session Active record to display.
 * @returns A detached article element containing the record information and actions.
 */
function createSessionItem(session: Session): HTMLElement {
  // Issue: prototype notes were interpolated directly into HTML.
  // Rule: notes and all other record values must be inserted as text, never parsed markup.
  // Analysis: user-controlled strings can contain HTML that the browser interprets.
  // Conclusion: create DOM elements and assign their textContent properties.
  const item = document.createElement("article");
  item.className = "session-item";
  const info = document.createElement("div");
  info.className = "session-item-info";
  const date = document.createElement("div");
  date.className = "session-item-date";
  const time = localDateTimeFromString(session.datetime);
  const practiceLabel = session.practice === "shambhavi"
    ? session.sessionType === "morning" ? "Morning (MS)" : "Evening (ES)"
    : session.practice === "isha" ? "Isha Kriya" : "Sodarshan Chakra Kriya";
  date.textContent = `${time.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  })} - ${practiceLabel}`;
  const details = document.createElement("div");
  details.className = "session-item-details";
  const timeLabel = time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const description = session.practice === "shambhavi"
    ? `Time: ${timeLabel} | Version: ${session.version === "full" ? "Full" : "Core"}`
    : session.practice === "isha"
      ? `Time: ${timeLabel}`
      : `Time: ${timeLabel} | Length: ${session.lengthMinutes} min | Source: ${session.source}`;
  const note = session.notes
    ? ` | Notes: ${session.notes.length > 30 ? `${session.notes.slice(0, 30)}...` : session.notes}`
    : "";
  details.textContent = `${description}${note}`;
  info.append(date, details);

  const actions = document.createElement("div");
  actions.className = "session-item-actions";
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "button-small";
  edit.textContent = "Edit";
  edit.dataset.editId = session.id;
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "button-small delete";
  remove.textContent = "Delete";
  remove.dataset.deleteId = session.id;
  actions.append(edit, remove);
  item.append(info, actions);
  return item;
}

/**
 * Returns the local-date string one calendar day before the supplied date.
 * @param value Local YYYY-MM-DD date.
 * @returns Previous local calendar date as YYYY-MM-DD.
 */
function previousDate(value: string): string {
  const date = localDateTimeFromString(`${value}T12:00`);
  date.setDate(date.getDate() - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Returns the local-date string two calendar days before the supplied date.
 * @param value Local YYYY-MM-DD date.
 * @returns Local calendar date two days earlier as YYYY-MM-DD.
 */
function twoDaysAgo(value: string): string {
  const date = localDateTimeFromString(`${value}T12:00`);
  date.setDate(date.getDate() - 2);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
