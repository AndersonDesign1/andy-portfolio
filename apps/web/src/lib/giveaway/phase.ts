import { CLOSES_AT, LIVE, OPENS_AT } from "@/data/giveaway";

/**
 * "off": not announced yet, so the site shows last year's ending.
 * "soon": announced and counting down, but nobody can enter yet.
 * "open": taking entries. "closed": past the closing date.
 */
export type Phase = "closed" | "off" | "open" | "soon";

/** True on branch previews only (set at build time in astro.config.mjs). */
export const IS_PREVIEW = import.meta.env.PUBLIC_BRANCH_PREVIEW === "true";

export const phaseAt = (now: Date): Exclude<Phase, "off"> => {
  if (now < OPENS_AT) {
    return "soon";
  }

  return now > CLOSES_AT ? "closed" : "open";
};

/** `now` is the giveaway's own clock: see clock.ts. */
export const currentPhase = (now: Date): Phase =>
  LIVE || IS_PREVIEW ? phaseAt(now) : "off";

/** For pages built ahead of time, which can only go by when they were built. */
export const isAnnounced = () => {
  const phase = currentPhase(new Date());

  return phase === "soon" || phase === "open";
};

/** What the countdown shows before its script takes over. */
export const timeLeft = (now: Date) => {
  const until = phaseAt(now) === "soon" ? OPENS_AT : CLOSES_AT;

  const seconds = Math.max(
    0,
    Math.floor((until.getTime() - now.getTime()) / 1000)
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
