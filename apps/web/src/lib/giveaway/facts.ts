import {
  CLOSES_ON,
  CLOSES_TIME,
  CONDITIONS,
  OPENS_ON,
  OPENS_TIME,
  WORDS,
} from "@/data/giveaway";
import { currentPhase } from "@/lib/giveaway/phase";

const bullets = (lines: readonly string[]) =>
  lines.map((line) => `- ${line}`).join("\n");

const ways = Object.values(WORDS.otherWays)
  .map(({ line, title }) => `- ${title} ${line}`)
  .join("\n");

const SOON = `### ${WORDS.name}, the New Year giveaway (not open yet)
Anderson is building free websites for small businesses. Entries open on ${OPENS_ON} at ${OPENS_TIME}, and close on ${CLOSES_ON} at ${CLOSES_TIME}. Until it opens nobody can enter or ask for a discount, and the forms aren't available, so send people to [the giveaway page](/giveaway), which counts down to it. Say when it opens whenever someone asks how to enter.`;

const OPEN = `### ${WORDS.name}, the New Year giveaway (open now)
Anderson is building free websites for small businesses. The page is [the giveaway page](/giveaway), people enter on [the entry form](/giveaway/enter), and it closes on ${CLOSES_ON} at ${CLOSES_TIME}. Startups, apps and bigger businesses ask for a discount on [the discount form](/giveaway/discount).`;

const DETAILS = `The lines below are his own words, so "I" is Anderson and "you" is the person entering.

To enter, all ${CONDITIONS.length} of these have to be true:
${CONDITIONS.map(({ detail, title }, i) => `${i + 1}. ${title}. ${detail}`).join("\n")}

What Anderson is covering:
${bullets(WORDS.iCover)}

What the business covers:
${bullets(WORDS.youCover)}

How it works:
${bullets(WORDS.steps.map(({ line, title }) => `${title}: ${line}`))}

Other ways in:
${ways}

When someone asks about the giveaway:
- Answer from this section only. If it isn't covered here, say so and point them to [the contact page](/contact).
- Never say or hint that someone will win, will qualify or will get a discount, and never name a discount amount. Anderson decides after he has gone through the entries.
- You can't see entries. Don't say who has entered, how many have, or whether someone's entry arrived. If they entered, the email Anderson sent them says what to do next.
- You can't enter for anyone or take their details. They fill in the form themselves.`;

const CLOSED = `### ${WORDS.name}, the New Year giveaway (closed)
Entries for Anderson's free websites for small businesses closed on ${CLOSES_ON}. Everyone who confirmed an entry hears from him by email. You can't see entries or results. For a new project, send people to [the contact page](/contact).`;

/** What the site's AI knows about the giveaway; nothing until it's announced. */
export const giveawayFacts = (now: Date) => {
  switch (currentPhase(now)) {
    case "closed": {
      return CLOSED;
    }

    case "open": {
      return `${OPEN} ${DETAILS}`;
    }

    case "soon": {
      return `${SOON} ${DETAILS}`;
    }

    default: {
      return "";
    }
  }
};
