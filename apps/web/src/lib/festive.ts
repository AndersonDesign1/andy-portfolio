/*
 * What the site wears and when, by the visitor's own clock, so each look
 * comes and goes by itself without a deploy.
 */

const DECEMBER = 11;
const JANUARY = 0;

/** The welcome stays up through 15 January 2027. */
const WELCOME_YEAR = 2027;
const WELCOME_LAST_DAY = 15;

/**
 * Midnight opens on the last seconds of 2026, so it starts this long before
 * the year does. The same length as its countdown (new-year/midnight.ts).
 */
const SHOW_LEAD_MS = 3700;

export type Season = "new-year" | "snow";

export const seasonOn = (now: Date): Season | null => {
  // The show belongs to the new year, though it starts just before it.
  const day = new Date(now.getTime() + SHOW_LEAD_MS);

  if (day.getMonth() === DECEMBER) {
    return "snow";
  }

  const welcoming =
    day.getFullYear() === WELCOME_YEAR &&
    day.getMonth() === JANUARY &&
    day.getDate() <= WELCOME_LAST_DAY;

  return welcoming ? "new-year" : null;
};

/** How long until the countdown to 2027 starts, if that's still to come today. */
export const msUntilShow = (now: Date): number | null => {
  const ms =
    new Date(WELCOME_YEAR, JANUARY, 1).getTime() - SHOW_LEAD_MS - now.getTime();

  return ms > 0 && ms < 86_400_000 ? ms : null;
};
