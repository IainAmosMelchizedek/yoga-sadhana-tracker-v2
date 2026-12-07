/**
 * Gets a required DOM element and fails clearly if the page markup is incomplete.
 * @param id Required element ID.
 * @returns The matching element with the requested type.
 * @throws Error if the element is missing.
 */
export function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required page element: #${id}`);
  return element as T;
}

/**
 * Sets a text-only status message to avoid interpreting user input as markup.
 * @param id Required element ID.
 * @param value Plain text to display.
 * @returns Nothing.
 */
export function setText(id: string, value: string): void {
  byId(id).textContent = value;
}
