/**
 * Formats a date using local calendar parts rather than UTC conversion.
 * @param date Date whose local calendar date is required.
 * @returns The date as YYYY-MM-DD in the device time zone.
 */
export function localDateString(date: Date): string {
  // Issue: ISO serialization converts local evening sessions to the next UTC date.
  // Rule: a session belongs to the local calendar day where it was practiced.
  // Analysis: UTC getters/serialization can cross midnight relative to the device.
  // Conclusion: format the local year, month, and day directly.
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Formats a date and time using the device's local time zone.
 * @param date Date whose local calendar time is required.
 * @returns The date and time as YYYY-MM-DDTHH:MM in local time.
 */
export function localDateTimeString(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${localDateString(date)}T${hours}:${minutes}`;
}

/**
 * Converts a local YYYY-MM-DD value into a local-midnight Date.
 * @param value Local calendar date in YYYY-MM-DD form.
 * @returns A Date at local midnight on that date.
 */
export function localDateFromString(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Converts a local datetime input value into a Date without UTC interpretation.
 * @param value Local datetime in YYYY-MM-DDTHH:MM form.
 * @returns A Date representing the corresponding device-local time.
 */
export function localDateTimeFromString(value: string): Date {
  const [date, time] = value.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

/**
 * Returns the local date a number of calendar days from the given date.
 * @param date Starting date in local time.
 * @param amount Calendar days to add; negative values move backward.
 * @returns A new Date retaining local midnight.
 */
export function addLocalDays(date: Date, amount: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + amount);
  return result;
}

/**
 * Checks the exact local date representation used by the storage schema.
 * @param value Candidate YYYY-MM-DD string.
 * @returns Whether the string represents a real local calendar date.
 */
export function isLocalDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    localDateString(localDateFromString(value)) === value;
}

/**
 * Checks the exact local datetime representation used by the storage schema.
 * @param value Candidate YYYY-MM-DDTHH:MM string.
 * @returns Whether the string represents a real local date and time.
 */
export function isLocalDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) &&
    localDateTimeString(localDateTimeFromString(value)) === value;
}
