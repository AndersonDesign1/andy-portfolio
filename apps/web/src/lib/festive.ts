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

/** A timer can't wait longer than this (2^31 ms, near 25 days). */
const LONGEST_WAIT_MS = 2_147_483_647;

/** How long until the welcome starts or ends, for a page that stays open. */
export const msUntilChange = (now: Date): number | null => {
  const ends = new Date(...WELCOME.until).getTime();
  const next = [welcomeStarts(), ends].find((time) => time > now.getTime());
  const ms = next === undefined ? null : next - now.getTime();

  return ms !== null && ms <= LONGEST_WAIT_MS ? ms : null;
};

/** The AI page is a full-screen tool: nothing over it, and no button for it. */
export const isBare = (pathname: string) => /^\/ai(?:\/|$)/u.test(pathname);
