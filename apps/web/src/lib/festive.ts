/*
 * What the site wears and when, by the visitor's own clock, so each look
 * comes and goes by itself without a deploy.
 */

const DECEMBER = 11;

/** The welcome to 2027 runs through 15 January. Year, month (from 0), day. */
export const WELCOME = {
  from: [2027, 0, 1],
  until: [2027, 0, 16],
} as const;

/**
 * Midnight opens on the last seconds of 2026, so it starts this long before
 * the year does. The same length as its countdown (new-year/midnight.ts).
 */
const SHOW_LEAD_MS = 3700;

const welcomeStarts = () => new Date(...WELCOME.from).getTime() - SHOW_LEAD_MS;

export type Season = "new-year" | "snow";

export const seasonOn = (now: Date): Season | null => {
  const time = now.getTime();

  if (time >= welcomeStarts() && time < new Date(...WELCOME.until).getTime()) {
    return "new-year";
  }

  return now.getMonth() === DECEMBER ? "snow" : null;
};

/** How long until the countdown to 2027 starts, if that's within a day. */
export const msUntilShow = (now: Date): number | null => {
  const ms = welcomeStarts() - now.getTime();

  return ms > 0 && ms < 86_400_000 ? ms : null;
};
