/** Track-timeline constants shared with the Sodarshan timetable. */
export const SODARSHAN_LEAD_IN_SECONDS = 3;
export const SODARSHAN_FIRST_BELL_SECONDS = 27;
export const SODARSHAN_STILLNESS_SECONDS = 180;
export const SODARSHAN_GUIDE_TITLE = "How I practice";
export const SODARSHAN_TIMETABLE_HEADERS = ["What happens", "Sound", "Time"];

/** One row displayed in the selected-length track timetable. */
export interface SodarshanTimetableRow {
  /** Track event. */
  what: string;
  /** Audio cue. */
  sound: string;
  /** Relative time or duration. */
  time: string;
}

/** A nested numbered or bulleted practice guide. */
interface SodarshanGuideGroup {
  heading: string;
  steps: string[];
  ordered?: boolean;
  footer?: string;
}

/** One titled section in the collapsible practice guide. */
interface SodarshanGuideSection {
  heading: string;
  steps?: string[];
  ordered?: boolean;
  footer?: string;
  groups?: SodarshanGuideGroup[];
}

/**
 * Builds the selected track timetable from the shared track timing constants.
 * @param lengthMinutes Selected practice length.
 * @returns Timetable rows in track order.
 */
export function getSodarshanTimetable(
  lengthMinutes: 16 | 32 | 62,
): SodarshanTimetableRow[] {
  // Issue: displayed cues must remain aligned with the committed MP3 timeline.
  // Rule: derive each event from the lead-in, first-bell, stillness, and selected length.
  // Analysis: tools/audio/build_sodarshan_tracks.py constructs the tracks using these offsets.
  // Conclusion: update these constants and this table if that script's timing changes.
  const practiceSeconds = lengthMinutes * 60;
  const closingSeconds = SODARSHAN_FIRST_BELL_SECONDS + practiceSeconds;
  return [
    { what: "Settle", sound: "quiet", time: "0:00" },
    {
      what: "Tune in: Om Namo Guru Dev Namo, 3 times",
      sound: "chant",
      time: formatTime(SODARSHAN_LEAD_IN_SECONDS),
    },
    {
      what: "Breath cycle begins",
      sound: "3 bells, 4 seconds apart",
      time: formatTime(SODARSHAN_FIRST_BELL_SECONDS),
    },
    {
      what: "Breath cycle",
      sound: "deep-stillness music",
      time: `${lengthMinutes} min`,
    },
    { what: "Closing: 3 breaths", sound: "gong", time: formatTime(closingSeconds) },
    { what: "Stillness", sound: "return-to-stillness music", time: `${SODARSHAN_STILLNESS_SECONDS / 60} min` },
    {
      what: "End",
      sound: "final bell",
      time: formatTime(closingSeconds + SODARSHAN_STILLNESS_SECONDS),
    },
  ];
}

/**
 * Formats an offset as minutes and zero-padded seconds.
 * @param seconds Track offset in seconds.
 * @returns A M:SS timestamp.
 */
function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Exact practice notes shown in the collapsible Sodarshan guidance. */
export const SODARSHAN_PRACTICE_GUIDE: SodarshanGuideSection[] = [
  {
    heading: "Before you press play",
    steps: [
      "Sit comfortably, on the floor or in a chair.",
      "Elevate the hips with a pillow under the tush.",
      "Spine upright, chest open, chin slightly tucked.",
      "Eyes closed, gaze at the third eye.",
      "Water nearby.",
    ],
  },
  {
    heading: "Tune in (chant)",
    steps: [
      "Chant Om Namo Guru Dev Namo three times, in call and response.",
      '"I bow to All that Is."',
    ],
  },
  {
    heading: "Breath cycle (from the three bells until the gong)",
    groups: [
      {
        heading: "Hand position",
        steps: [
          "Right hand: the thumb closes the right nostril; the pinky closes the left nostril.",
          "Left hand: Gyan Mudra on the knee.",
        ],
      },
      {
        heading: "One full round",
        steps: [
          "Close the LEFT nostril.",
          "Inhale through the RIGHT nostril.",
          "Hold the breath.",
          "Perform 16 navel pumps.",
          "Close the RIGHT nostril.",
          "Exhale through the LEFT nostril.",
        ],
        ordered: true,
        footer: "Repeat continuously until the gong.",
      },
      {
        heading: "Navel pumping",
        steps: [
          "Sharp contraction inward; pull the navel toward the spine.",
          "Keep the chest relaxed; maintain the breath hold throughout.",
          "Start gently and increase intensity over time.",
        ],
      },
      {
        heading: "Rhythm",
        steps: ["Inhale: steady and full. Hold: 16 controlled pumps. Exhale: slow and complete."],
      },
    ],
  },
  {
    heading: "Closing (at the gong)",
    steps: [
      "Inhale deeply through both nostrils.",
      "Hold, and gently push the energy up and out through the crown.",
      "Exhale fully.",
    ],
    ordered: true,
    footer: "Repeat 3 times.",
  },
  {
    heading: "Stillness (after the closing breaths, until the final bell)",
    steps: ["Sit in stillness."],
  },
  {
    heading: "After the final bell",
    steps: [
      "Drink some water.",
      "Go for a barefoot walk to connect with this dimension and the body we are housed in.",
    ],
  },
];
