import { getCurrentCycleDates, getDayStatus } from "../domain/mandala";
import { calculateHomeDashboard } from "../domain/stats";
import type { Session } from "../domain/types";
import { byId } from "./dom";

const ROW_SIZES = [2, 4, 6, 8, 8, 6, 4, 2];

/**
 * Renders the empty-or-filled 40-day mandala and all home statistics.
 * @param sessions Active sessions for dashboard calculations and status rendering.
 * @returns Nothing.
 */
export function renderDashboard(sessions: readonly Session[]): void {
  const home = calculateHomeDashboard(sessions);
  const { sessions: active, journey: stats } = home;
  byId("year-cycle-info").textContent = `${stats.cycle} of 9`;
  byId("total-sessions").textContent = String(active.length);
  byId("days-remaining").textContent = String(stats.daysLeft);
  byId("cycle-percentage").textContent = `${stats.cyclePercent}%`;
  byId("journey-percentage").textContent = `${stats.journeyPercent}%`;
  byId("cycle-display").textContent = `Day ${stats.dayInCycle} of Cycle ${stats.cycle}`;
  byId("shambhavi-total").textContent = String(home.shambhaviTotal);
  byId("isha-total").textContent = String(home.ishaTotal);
  byId("status-message").textContent = home.statusMessage;
  renderMandala(active);
}

/**
 * Builds the fixed mandala arrangement and assigns each populated day's status.
 * @param sessions Active records used to fill the current-cycle circles.
 * @returns Nothing.
 */
function renderMandala(sessions: readonly Session[]): void {
  const grid = byId("mandala-grid");
  grid.replaceChildren();
  for (const size of ROW_SIZES) {
    const row = document.createElement("div");
    row.className = "mandala-row";
    for (let index = 0; index < size; index += 1) {
      const circle = document.createElement("span");
      circle.className = "mandala-circle";
      row.append(circle);
    }
    grid.append(row);
  }

  const dates = getCurrentCycleDates(sessions);
  const circles = grid.querySelectorAll<HTMLElement>(".mandala-circle");
  circles.forEach((circle, index) => {
    const date = dates[index];
    if (!date) {
      circle.setAttribute("aria-label", "Not Yet");
      return;
    }
    const status = getDayStatus(date, sessions);
    circle.classList.add(status);
    circle.setAttribute("aria-label", `${date}: ${status}`);
  });
}
