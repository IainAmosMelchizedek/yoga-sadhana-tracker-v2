import { localDateTimeFromString } from "./dates";
import type { Practice, Session } from "./types";

/**
 * Quotes a CSV field when needed and doubles embedded quote characters.
 * @param value Untrusted field value to serialize.
 * @returns A CSV-safe field.
 */
export function escapeCsvField(value: string): string {
  // Issue: commas, quotes, and line breaks in notes can corrupt CSV columns.
  // Rule: quote fields containing CSV delimiters and double any embedded quote.
  // Analysis: escaping every field preserves the existing column structure safely.
  // Conclusion: apply standard field escaping before joining rows.
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * Creates the prototype-compatible CSV columns for one practice or all practices.
 * @param sessions Stored records; soft-deleted entries are omitted.
 * @param practice Practice-specific export or the combined export.
 * @returns CSV content with the prototype column names and CRLF rows.
 */
export function buildCsv(
  sessions: readonly Session[],
  practice: Practice | "all",
): string {
  const active = sessions.filter(
    (session) => session.deletedAt === null &&
      (practice === "all" || session.practice === practice),
  );
  if (practice === "shambhavi") {
    const shambhavi = active.filter(
      (session): session is Extract<Session, { practice: "shambhavi" }> =>
        session.practice === "shambhavi",
    );
    return rows(
      ["Date", "Time", "Session Type", "Version", "Notes"],
      shambhavi.map((session) => {
        const { date, time } = displayDateTime(session.datetime);
        return [date, time, session.sessionType, session.version, session.notes];
      }),
    );
  }
  if (practice === "isha") {
    const isha = active.filter(
      (session): session is Extract<Session, { practice: "isha" }> =>
        session.practice === "isha",
    );
    return rows(
      ["Date", "Time", "Duration", "Notes"],
      isha.map((session) => {
        const { date, time } = displayDateTime(session.datetime);
        return [date, time, session.duration, session.notes];
      }),
    );
  }
  if (practice === "sodarshan") {
    const sodarshan = active.filter(
      (session): session is Extract<Session, { practice: "sodarshan" }> =>
        session.practice === "sodarshan",
    );
    return rows(
      ["Date", "Time", "Length (minutes)", "Source", "Notes"],
      sodarshan.map((session) => {
        const { date, time } = displayDateTime(session.datetime);
        return [date, time, String(session.lengthMinutes), session.source, session.notes];
      }),
    );
  }
  return rows(
    ["Type", "Date", "Time", "Details", "Notes"],
    active.map((session) => {
      const { date, time } = displayDateTime(session.datetime);
      const details = session.practice === "shambhavi"
        ? `${session.sessionType} - ${session.version}`
        : session.practice === "isha"
          ? session.duration
          : `${session.lengthMinutes} min`;
      return [
        session.practice === "shambhavi" ? "Shambhavi" :
          session.practice === "isha" ? "Isha Kriya" : "Sodarshan Chakra Kriya",
        date,
        time,
        details,
        session.notes,
      ];
    }),
  );
}

/**
 * Converts a local datetime string to the localized date and time labels used in CSV.
 * @param value Local YYYY-MM-DDTHH:MM string.
 * @returns Localized date and time labels.
 */
function displayDateTime(value: string): { date: string; time: string } {
  const date = localDateTimeFromString(value);
  return {
    date: date.toLocaleDateString(),
    time: date.toLocaleTimeString(),
  };
}

/**
 * Serializes a header and data records as CRLF-terminated CSV rows.
 * @param headers Column names.
 * @param records Rows of field values.
 * @returns CSV text with a final CRLF.
 */
function rows(headers: string[], records: string[][]): string {
  return [headers, ...records].map((record) => record.map(escapeCsvField).join(",")).join("\r\n") + "\r\n";
}
