import { CLOSES_ON } from "@/data/giveaway";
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
      "Thanks for entering my website giveaway. Press the button to confirm your entry, because it only counts once you do.",
      `Entries close on ${CLOSES_ON}, and I'll email you from this address after that.`,
      "If you didn't enter, ignore this and nothing will happen.",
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
    return "Will buy one";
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
  compose(`You've won a free website for ${entry.business}`, [
    hello(entry.name),
    `I read every entry, and I'd like to build the website for ${entry.business}.`,
    entry.personal_line,
    entry.domain_plan === "have"
      ? "Reply to this email and tell me the best time to talk this week."
      : "Reply to this email and tell me the best time to talk this week. I'll help you choose a domain to buy before we start.",
    "As agreed, I cover the build, the hosting and the backend for one year. Your domain, any extras like business email, and the costs after that year are yours.",
    "Anderson",
  ]);

const offerMail = (entry: Entry) =>
  compose(`${entry.discount}% off a website for ${entry.business}`, [
    hello(entry.name),
    `I didn't pick ${entry.business} for the free website this time, but I'd still like to build it with you at ${entry.discount}% off.`,
    entry.personal_line,
    "If you're interested, reply to this email and I'll send you a price.",
    "Anderson",
    'You ticked a box to hear about a discount when you entered. Reply "no thanks" and I won\'t email you about it again.',
  ]);

const declinedMail = (entry: Entry) =>
  compose("About your giveaway entry", [
    hello(entry.name),
    `I read every entry, and I didn't pick ${entry.business} for the free website this time.`,
    entry.personal_line,
    "Thank you for telling me about it, and I wish you well with the business.",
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
