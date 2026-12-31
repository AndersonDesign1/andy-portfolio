import { CLOSES_AT, LIVE } from "@/data/giveaway";

/**
 * "off": not announced yet, so the site shows last year's ending.
 * "open": taking entries. "closed": past the closing date.
 */
export type Phase = "closed" | "off" | "open";

/** True on branch previews only (set at build time in astro.config.mjs). */
export const IS_PREVIEW = import.meta.env.PUBLIC_BRANCH_PREVIEW === "true";

export const currentPhase = (): Phase => {
  if (!(LIVE || IS_PREVIEW)) {
    return "off";
  }

  return new Date() > CLOSES_AT ? "closed" : "open";
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Full days to go after today: 0 on the last day. */
export const daysLeft = () =>
  Math.max(0, Math.floor((CLOSES_AT.getTime() - Date.now()) / DAY_MS));
