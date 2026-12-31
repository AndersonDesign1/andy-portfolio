import type { AstroCookies } from "astro";

import { CLOSES_AT, OPENS_AT } from "@/data/giveaway";
import { IS_PREVIEW } from "@/lib/giveaway/phase";

/**
 * The giveaway goes by the server's clock, never the visitor's. Branch
 * previews can move that clock, to see each state and the moments it changes:
 * open /giveaway?see=open there, or any other name in SEE. The browser keeps
 * it until ?see=now. The live site has no such thing.
 */
const COOKIE = "giveaway-clock";

const SECONDS = 1000;
const HOURS = 60 * 60 * SECONDS;

const SEE = new Map([
  ["closed", CLOSES_AT.getTime() + HOURS],
  ["closing", CLOSES_AT.getTime() - 30 * SECONDS],
  ["open", OPENS_AT.getTime() + HOURS],
  ["opening", OPENS_AT.getTime() - 30 * SECONDS],
]);

interface Visit {
  cookies: AstroCookies;
}

/** What time it is for the giveaway. */
export const giveawayNow = ({ cookies }: Visit) => {
  const moved = IS_PREVIEW ? Number(cookies.get(COOKIE)?.value ?? 0) : 0;

  return new Date(Date.now() + (Number.isFinite(moved) ? moved : 0));
};

/** Follows ?see= on a preview; does nothing on the live site. */
export const moveClock = ({ cookies, url }: Visit & { url: URL }) => {
  const see = IS_PREVIEW ? url.searchParams.get("see") : null;

  if (see === null) {
    return;
  }

  const seen = SEE.get(see);
  const moved = seen === undefined ? 0 : seen - Date.now();

  cookies.set(COOKIE, String(moved), {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
  });
};
