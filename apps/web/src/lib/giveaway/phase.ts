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

/** What the countdown shows before its script takes over. */
export const timeLeft = () => {
  const seconds = Math.max(
    0,
    Math.floor((CLOSES_AT.getTime() - Date.now()) / 1000)
  );

  return [
    { label: "days", value: Math.floor(seconds / 86_400) },
    { label: "hours", value: Math.floor(seconds / 3600) % 24 },
    { label: "minutes", value: Math.floor(seconds / 60) % 60 },
    { label: "seconds", value: seconds % 60 },
  ].map(({ label, value }) => ({
    label,
    value: String(value).padStart(2, "0"),
  }));
};
