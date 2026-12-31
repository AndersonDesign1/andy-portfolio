import { CLOSES_ON, CLOSES_TIME } from "@/data/giveaway";
import { escapeHtml, greetingName } from "@/lib/email-text";
import type { Entry } from "@/lib/giveaway/entries";

export interface Mail {
  html: string;
  subject: string;
  text: string;
}

interface Button {
  href: string;
  label: string;
}

const paragraph = (line: string) =>
  `<p style="margin:0 0 16px">${escapeHtml(line).replaceAll("\n", "<br>")}</p>`;

/**
 * Plain emails, like ones I'd type: paragraphs, and one button when there's
 * something to open. The text version always says the same thing.
 */
const compose = (
  subject: string,
  paragraphs: string[],
  button?: Button
): Mail => {
  const lines = paragraphs.filter(Boolean);
  const [first = "", ...rest] = lines;

  const link = button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(button.href)}" style="background:#171717;border-radius:999px;color:#f0f0f0;display:inline-block;font-weight:500;padding:12px 20px;text-decoration:none">${escapeHtml(button.label)}</a></p>`
    : "";

  return {
    html: `<div style="color:#171717;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:520px">${paragraph(first)}${rest.slice(0, 1).map(paragraph).join("")}${link}${rest.slice(1).map(paragraph).join("")}</div>`,
    subject,
    text: [
      first,
      ...rest.slice(0, 1),
      ...(button ? [`${button.label}: ${button.href}`] : []),
      ...rest.slice(1),
    ].join("\n\n"),
  };
};

const hello = (name: string) => {
  const first = greetingName(name);

  return first ? `Hi ${first},` : "Hi,";
};

/** Repeats nothing they typed except a first name, like the contact reply. */
export const confirmMail = (name: string, href: string) =>
  compose(
    "Confirm your giveaway entry",
    [
      hello(name),
      "Thanks for entering the giveaway. One last thing: press the button so I know this email works, because your entry doesn't count until you do.",
      `It closes on ${CLOSES_ON} at ${CLOSES_TIME}. After that I'll go through everything and email you, picked or not.`,
      "If this wasn't you, just ignore it.",
      "Anderson",
    ],
    { href, label: "Confirm my entry" }
  );

export const signInMail = (href: string) =>
  compose(
    "Sign in to your giveaway dashboard",
    [
      "Hi Anderson,",
      "This link signs you in. It works once, for the next 15 minutes.",
      "If you didn't ask for it, ignore it.",
    ],
    { href, label: "Open the dashboard" }
  );

export const domainLine = ({ domain, domain_plan: plan }: Entry) => {
  if (plan === "buy") {
    return domain ? `Getting one, wants ${domain}` : "Getting one";
  }

  return domain ? `Has ${domain}` : "Has one";
};

/** What I get once someone confirms. Replying writes to them. */
export const newEntryMail = (entry: Entry, dashboard: string) =>
  compose(
    // A header, not HTML: it has to stay on one line.
    `Giveaway entry: ${entry.business.replaceAll(/\s+/gu, " ")}`,
    [
      `${entry.name} confirmed an entry for ${entry.business}.`,
      `Email: ${entry.email}\nFind them: ${entry.presence}\nDomain: ${domainLine(entry)}\nDiscount emails: ${entry.offers_opt_in ? "yes" : "no"}`,
      `The business:\n${entry.about}`,
      `What the website should do:\n${entry.goal}`,
    ],
    { href: dashboard, label: "Open the dashboard" }
  );

const winnerMail = (entry: Entry) =>
  compose(`You got it: a free website for ${entry.business}`, [
    hello(entry.name),
    `I went through every entry, and I picked ${entry.business}. I'm building your website.`,
    entry.personal_line,
    entry.domain_plan === "have"
      ? "Reply to this email with a good time to talk this week, and we'll get started."
      : "You told me you're getting a domain, so that comes first. Once you've bought it, reply with the name and a good time to talk, and we'll get started.",
    "Quick reminder of what we agreed: I'm covering the build, the backend and the hosting for one year. You're covering your domain, any extras like business email, and everything after that first year.",
    "Anderson",
  ]);

const offerMail = (entry: Entry) =>
  compose(`${entry.discount}% off a website for ${entry.business}`, [
    hello(entry.name),
    `I didn't pick ${entry.business} for the free website this time. I'd still like to build it with you though, so here's ${entry.discount}% off.`,
    entry.personal_line,
    "If you want it, reply to this email and I'll send you a price.",
    "Anderson",
    "You're getting this because you ticked the discount box when you entered. Reply \"no thanks\" and I won't email you about it again.",
  ]);

const declinedMail = (entry: Entry) =>
  compose("Your giveaway entry", [
    hello(entry.name),
    `I went through every entry, and I didn't pick ${entry.business} this time.`,
    entry.personal_line,
    "Thanks for telling me about it. I hope the business has a great year.",
    "Anderson",
  ]);

/** The email an entry's decision would send, or null while it's undecided. */
export const resultMail = (entry: Entry): Mail | null => {
  switch (entry.decision) {
    case "winner": {
      return winnerMail(entry);
    }

    case "offer": {
      return entry.discount ? offerMail(entry) : null;
    }

    case "declined": {
      return declinedMail(entry);
    }

    default: {
      return null;
    }
  }
};
