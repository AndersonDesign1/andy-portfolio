import { CLOSES_ON, CLOSES_TIME, CONDITIONS } from "@/data/giveaway";
import { escapeHtml, greetingName } from "@/lib/email-text";
import type { Entry } from "@/lib/giveaway/entries";
import { MAINTENANCE } from "@/lib/giveaway/form";
import type { Route } from "@/lib/giveaway/form";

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

/** For a subject: a header has to stay on one line. */
const oneLine = (text: string) => text.replaceAll(/\s+/gu, " ");

const hello = (name: string) => {
  const first = greetingName(name);

  return first ? `Hi ${first},` : "Hi,";
};

/**
 * Goes out the moment someone sends the form. It repeats nothing they typed
 * except a first name, like the contact reply, because the address isn't
 * proven to be theirs yet.
 */
export const receivedMail = (route: Route, name: string, href: string) => {
  const free = route === "free";

  return compose(
    free
      ? "I've got your giveaway entry, one last step"
      : "I've got your message, one last step",
    [
      hello(name),
      `${free ? "Your entry just came in, thank you" : "Your project just came in, thank you"}. Press the button so I know this email works, because ${free ? "your entry doesn't count" : "I won't see it"} until you do.`,
      `The giveaway closes on ${CLOSES_ON} at ${CLOSES_TIME}. ${free ? "After that I'll go through everything and email you, picked or not." : "I'll read yours and reply by email."}`,
      "If this wasn't you, just ignore it.",
      "Anderson",
    ],
    { href, label: free ? "Confirm my entry" : "Confirm my email" }
  );
};

/** Once they've opened the link: it's in, and here's what they agreed to. */
export const confirmedMail = (entry: Entry) =>
  entry.route === "free"
    ? compose(`You're in: ${oneLine(entry.business)}`, [
        hello(entry.name),
        `Your entry for ${entry.business} is confirmed, so there's nothing else to do. I'll email you after ${CLOSES_ON}, picked or not.`,
        `Here's what you agreed to, so you have it:\n${CONDITIONS.map(({ agree }) => `- ${agree}`).join("\n")}`,
        "If something changes, just reply to this email.",
        "Anderson",
      ])
    : compose(`I've got it: ${oneLine(entry.business)}`, [
        hello(entry.name),
        `Thanks for telling me about ${entry.business}. I'll read it properly and email you back.`,
        "If you want to add anything, just reply to this email.",
        "Anderson",
      ]);

const sentAt = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  month: "short",
  timeZone: "Africa/Lagos",
});

/** The time keeps Gmail from folding these into one, with a dead link on top. */
export const signInMail = (href: string) =>
  compose(
    `Your dashboard sign-in link, ${sentAt.format(new Date())}`,
    [
      "Hi Anderson,",
      "This link signs you in to your giveaway entries. It works once, for the next 15 minutes, and any link I sent before it has stopped working.",
      "If you didn't ask for it, ignore it.",
    ],
    { href, label: "Open the dashboard" }
  );

export const domainLine = ({ domain, domainPlan: plan }: Entry) => {
  if (plan === "buy") {
    return domain ? `Getting one, wants ${domain}` : "Getting one";
  }

  return domain ? `Has ${domain}` : "Has one";
};

/** What they said about maintenance after the free 3 months. */
export const maintenanceLine = ({ maintenance }: Entry) =>
  MAINTENANCE.find(({ value }) => value === maintenance)?.label ?? "";

/** What I get once someone confirms. Replying writes to them. */
export const newEntryMail = (entry: Entry, dashboard: string) =>
  compose(
    `${entry.route === "free" ? "Giveaway entry" : "Discount request"}: ${oneLine(entry.business)}`,
    [
      entry.route === "free"
        ? `${entry.name} confirmed an entry for ${entry.business}.`
        : `${entry.name} is asking for a discount for ${entry.business}.`,
      entry.route === "free"
        ? `Email: ${entry.email}\nFind them: ${entry.presence}\nDomain: ${domainLine(entry)}\nMaintenance after 3 months: ${maintenanceLine(entry)}\nDiscount emails: ${entry.offersOptIn ? "yes" : "no"}`
        : `Email: ${entry.email}${entry.presence ? `\nSee it: ${entry.presence}` : ""}`,
      `What they do:\n${entry.about}`,
      `What they need:\n${entry.goal}`,
    ],
    { href: dashboard, label: "Open the dashboard" }
  );

const winnerMail = (entry: Entry) =>
  compose(`You got it: a free website for ${oneLine(entry.business)}`, [
    hello(entry.name),
    `I went through every entry, and I picked ${entry.business}. I'm building your website.`,
    entry.personalLine,
    entry.domainPlan === "have"
      ? "Reply to this email with a good time to talk this week, and we'll get started."
      : "You told me you're getting a domain, so that comes first. Once you've bought it, reply with the name and a good time to talk, and we'll get started.",
    "Quick reminder of what we agreed: I'm covering the build, the backend, the hosting for one year and the maintenance for the first 3 months. You're covering your domain, any extras like business email, and everything after that.",
    "Anderson",
  ]);

const offerMail = (entry: Entry) =>
  compose(`${entry.discount}% off a website for ${oneLine(entry.business)}`, [
    hello(entry.name),
    `I didn't pick ${entry.business} for the free website this time. I'd still like to build it with you though, so here's ${entry.discount}% off.`,
    entry.personalLine,
    "If you want it, reply to this email and I'll send you a price.",
    "Anderson",
    "You're getting this because you said yes to a discount email when you entered. Reply \"no thanks\" and I won't email you about it again.",
  ]);

const declinedMail = (entry: Entry) =>
  compose("Your giveaway entry", [
    hello(entry.name),
    `I went through every entry, and I didn't pick ${entry.business} this time.`,
    entry.personalLine,
    "Thanks for telling me about it. I hope the business has a great year.",
    "Anderson",
  ]);

/** The same two answers, for people who came asking for a discount. */
const discountMail = (entry: Entry) =>
  compose(`${entry.discount}% off for ${oneLine(entry.business)}`, [
    hello(entry.name),
    `I read about ${entry.business}, and I'd like to work on it with you. Here's ${entry.discount}% off.`,
    entry.personalLine,
    "If you want it, reply to this email and I'll send you a price.",
    "Anderson",
  ]);

const passMail = (entry: Entry) =>
  compose(`About ${oneLine(entry.business)}`, [
    hello(entry.name),
    `I read about ${entry.business}, and I can't take it on right now.`,
    entry.personalLine,
    "Thanks for telling me about it. I hope it goes well this year.",
    "Anderson",
  ]);

/** The email an entry's decision would send, or null while it's undecided. */
export const resultMail = (entry: Entry): Mail | null => {
  switch (entry.decision) {
    case "winner": {
      return winnerMail(entry);
    }

    case "offer": {
      if (!entry.discount) {
        return null;
      }

      return entry.route === "free" ? offerMail(entry) : discountMail(entry);
    }

    case "declined": {
      return entry.route === "free" ? declinedMail(entry) : passMail(entry);
    }

    default: {
      return null;
    }
  }
};
