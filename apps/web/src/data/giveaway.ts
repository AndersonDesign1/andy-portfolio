/**
 * This year's giveaway: every date, condition and line that might change is
 * in this file. The page, the form, the emails and the dashboard read it.
 */

/** Keeps each giveaway's entries apart in the database. */
export const EDITION = "2027-01";

/**
 * The switch. While false, the live site keeps saying the giveaway has ended
 * and takes no entries. Branch previews show it either way, for testing.
 */
export const LIVE = false;

/** The end of January 15 in Nigeria. */
export const CLOSES_AT = new Date("2027-01-15T23:59:59+01:00");

export const CLOSES_ON = "January 15";

export interface Condition {
  /** The page's version, spoken to the reader. */
  detail: string;
  /** What they tick on the form, and what's stored with their entry. */
  agree: string;
  title: string;
}

export const CONDITIONS: readonly Condition[] = [
  {
    agree: "This website is for a real small business that I run.",
    detail: "The website has to be for the business, not a personal page.",
    title: "You run a real small business",
  },
  {
    agree: "I'm not a developer or a programmer.",
    detail: "If you can build one yourself, leave this spot for someone else.",
    title: "You're not a developer",
  },
  {
    agree: "I'll get my own domain, and I'll pay to renew it every year.",
    detail: "That's your address, like yourshop.com. You buy it and renew it.",
    title: "You'll own your domain",
  },
  {
    agree:
      "It's free for one year. After that, I'll pay for hosting and everything else Anderson was covering.",
    detail: "After that, you pay for hosting and everything else I covered.",
    title: "It's free for one year",
  },
  {
    agree: "I'll pay for any extras I want, like business email.",
    detail: "Business email and other paid tools aren't part of the prize.",
    title: "Extras are yours to pay for",
  },
  {
    agree: "I check my email, and I'll reply when Anderson writes to me.",
    detail:
      "I'll reach you by email. If you won't be around, please don't enter.",
    title: "You'll answer my emails",
  },
];

export const I_COVER = [
  "Building the website",
  "Hosting for one year",
  "The backend and the code",
] as const;

export const YOU_COVER = [
  "Your domain, and renewing it",
  "Business email and other extras",
  "Hosting and upkeep after the first year",
] as const;

export const OFFERS_LABEL =
  "If I'm not picked, Anderson can email me about a discount.";
