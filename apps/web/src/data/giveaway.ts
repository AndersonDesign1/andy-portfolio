/**
 * This year's giveaway. What it says is one document in Graft, at
 * packages/content/content/giveaways/2027-01.mdx; what it does (the switch,
 * the opening and closing times, the spam check) is here. The page, the form, the emails,
 * the dashboard and the site's AI all read this file, so they can't say
 * different things.
 */
import words from "virtual:giveaway-words";

export { EDITION } from "@/lib/giveaway/edition";

/**
 * The switch. While false, the live site keeps saying the giveaway has ended
 * and takes no entries. Branch previews show it either way, for testing.
 */
export const LIVE = false;

/** The first minute of the year in Nigeria. Nobody can enter before it. */
export const OPENS_AT = new Date("2027-01-01T00:00:00+01:00");

export const OPENS_ON = "January 1";

export const OPENS_TIME = "12:00 AM, Nigeria time";

/** Friday, one minute before midnight in Nigeria. */
export const CLOSES_AT = new Date("2027-01-15T23:59:00+01:00");

export const CLOSES_ON = "January 15";

export const CLOSES_TIME = "11:59 PM, Nigeria time";

/** For lines that have to be true both before it opens and after. */
export const DATES = "January 1 to 15";

/** The words themselves, from the edition's document in Graft. */
export { default as WORDS } from "virtual:giveaway-words";

export const { conditions: CONDITIONS } = words;

/**
 * The spam check on the forms (Cloudflare Turnstile). This key is public; its
 * secret is TURNSTILE_SECRET_KEY, on the Worker and on its previews.
 */
export const TURNSTILE_SITE_KEY = "0x4AAAAAAHLAx-Vh2ZJfHBg-";

/** Named on each check, so a token from another form can't be used here. */
export const TURNSTILE_ACTION = "giveaway";
