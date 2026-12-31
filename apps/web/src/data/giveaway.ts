/**
 * This year's giveaway: every date, condition and line that might change is
 * in this file. The page, the form, the emails, the dashboard and the site's
 * AI all read it, so they can't say different things.
 */

/** Keeps each giveaway's entries apart in the database. */
export const EDITION = "2027-01";

/**
 * The switch. While false, the live site keeps saying the giveaway has ended
 * and takes no entries. Branch previews show it either way, for testing.
 */
export const LIVE = false;

/** Friday, one minute before midnight in Nigeria. */
export const CLOSES_AT = new Date("2027-01-15T23:59:00+01:00");

export const CLOSES_ON = "January 15";

export const CLOSES_TIME = "11:59 PM, Nigeria time";

export interface Condition {
  /** What they tick on the form, and what's stored with their entry. */
  agree: string;
  /** The page's version, spoken to the reader. */
  detail: string;
  title: string;
}

export const CONDITIONS: readonly Condition[] = [
  {
    agree: "I run a real small business, and the website is for it.",
    detail:
      "It has to be a genuine business, not a personal page or a portfolio.",
    title: "You run a real small business",
  },
  {
    agree: "I'm not a developer or a programmer.",
    detail: "If you can build one yourself, leave this for somebody who can't.",
    title: "You're not a developer",
  },
  {
    agree:
      "I have my own domain or I'm getting one, and I'll renew it every year.",
    detail:
      "That's your address online, like yourshop.com. If you don't have one yet, you can buy one, and I'll check it's yours before I start building.",
    title: "You have a domain, or you're getting one",
  },
  {
    agree:
      "It's free for one year. After that, I take over the hosting and everything else Anderson was covering.",
    detail:
      "After that, the hosting and everything else I was covering moves over to you.",
    title: "It's free for one year",
  },
  {
    agree:
      "Anderson maintains the website for the first 3 months. Any maintenance after that isn't free.",
    detail:
      "If you want me to keep going after that, tell me on the form. It isn't part of the giveaway, so we'd agree on it separately.",
    title: "I'll maintain it for the first 3 months",
  },
  {
    agree: "Business email and any other extras are on me.",
    detail:
      "Business email, paid tools, that kind of thing. If you want them, you can add them yourself.",
    title: "Extras are up to you",
  },
  {
    agree: "I check my email, and I'll reply when Anderson writes to me.",
    detail:
      "It's how I'll reach you. If you know you won't be around to reply, please don't enter.",
    title: "You check your email",
  },
];

export const I_COVER = [
  "Designing and building the website",
  "Hosting for the first year",
  "Maintenance for the first 3 months",
  "The backend and all of the code",
] as const;

export const YOU_COVER = [
  "Your domain, and renewing it every year",
  "Business email and any extras you want",
  "Maintenance after the first 3 months, if you want it",
  "Hosting and the rest, after the first year",
] as const;

/** What someone without a domain ticks before they can send their entry. */
export const DOMAIN_PROMISE = "I'm getting a domain for this business.";

export const OFFERS_LABEL =
  "If I'm not picked, Anderson can email me a discount.";

/** What happens after someone enters, in order. */
export const STEPS = [
  {
    line: "Fill in the form, then open the link I send to your email. If you don't open it, your entry doesn't count.",
    title: "You enter",
  },
  {
    line: "There's no fixed number of winners. If what you need is simple enough, I'll take on as many as I can.",
    title: "I go through them",
  },
  {
    line: "Picked or not, you'll hear from me. If it's a no, I might still have a discount for you, if you ticked that box on the form.",
    title: "I email you",
  },
] as const;

/** For people the free website isn't for. */
export const OTHER_WAYS = {
  discount: {
    line: "You might not qualify for the free website, but you can still ask me for a big discount. You'd get the same quality of work.",
    title: "Building a startup or an app, or running a bigger business?",
  },
  redesign: {
    line: "You can enter too, if you want it redesigned. Just put the address on the form.",
    title: "Already have a website?",
  },
  share: {
    line: "You probably know somebody who does. Send this to them.",
    title: "Don't have a business?",
  },
} as const;

/** What people can ask the site's AI about the giveaway, one tap each. */
export const QUESTIONS = [
  "Can I enter the giveaway without a domain?",
  "What happens after the free year?",
  "Can I get a discount for my startup?",
] as const;

/**
 * The spam check on the forms (Cloudflare Turnstile). This key is public; its
 * secret is TURNSTILE_SECRET_KEY, on the Worker and on its previews.
 */
export const TURNSTILE_SITE_KEY = "0x4AAAAAAHLAx-Vh2ZJfHBg-";

/** Named on each check, so a token from another form can't be used here. */
export const TURNSTILE_ACTION = "giveaway";
