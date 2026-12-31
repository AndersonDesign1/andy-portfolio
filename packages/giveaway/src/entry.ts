import { defineCollection, field } from "@usegraft/core";
import type { DataRecord, DocumentData } from "@usegraft/core";

export const ROUTES = ["free", "discount"] as const;

export const DECISIONS = ["undecided", "winner", "offer", "declined"] as const;

const MAX_ANSWER = 2000;
const MAX_LINE = 300;

/** What someone typed or picked on the form. Functions take the same fields. */
export const answers = {
  about: field.text({
    description: "What they do or what they're building.",
    maxLength: MAX_ANSWER,
  }),
  agreedTerms: field.array({
    description: "The conditions they ticked, word for word.",
    of: field.string(),
  }),
  business: field.string({
    description: "The business or the project.",
    maxLength: MAX_LINE,
  }),
  domain: field.string({
    description: "The domain they have or want.",
    maxLength: MAX_LINE,
    optional: true,
  }),
  domainPlan: field.select({
    description: "Whether they have a domain. Only the free route asks.",
    optional: true,
    options: ["have", "buy"],
  }),
  edition: field.string({ description: "Which giveaway, e.g. 2027-01." }),
  email: field.string({
    description: "As they typed it, for writing back.",
    maxLength: MAX_LINE,
  }),
  goal: field.text({
    description: "Why they need it, or what they need from me.",
    maxLength: MAX_ANSWER,
  }),
  maintenance: field.select({
    description:
      "Whether they want maintenance after the free months. Only the free route asks.",
    optional: true,
    options: ["yes", "no", "unsure"],
  }),
  name: field.string({ description: "Their name.", maxLength: MAX_LINE }),
  offersOptIn: field.boolean({
    description: "They said a discount can be emailed to them.",
  }),
  presence: field.string({
    description: "Where the business can be found today.",
    maxLength: MAX_LINE,
  }),
  route: field.select({
    description:
      "free is the giveaway; discount asks for a price on a bigger project.",
    options: ROUTES,
  }),
};

export const entries = defineCollection({
  authority: "db-authoritative",
  description:
    "People's giveaway entries. Private: names, emails and what they wrote.",
  fields: {
    ...answers,
    agreedAt: field.datetime({ description: "When they sent the form." }),
    businessKey: field.string({
      description: "The business without spacing or case, to spot repeats.",
    }),
    confirmSends: field.number({
      description: "Confirmation emails sent so far.",
      int: true,
    }),
    confirmSentAt: field.datetime({
      description: "When the last confirmation email went out.",
      optional: true,
    }),
    confirmTokenHash: field.string({
      description: "Hash of the token in their confirmation link.",
    }),
    confirmedAt: field.datetime({
      description: "When they opened the link. Without it, it doesn't count.",
      optional: true,
    }),
    decision: field.select({
      description: "What Anderson decided.",
      options: DECISIONS,
    }),
    discount: field.number({
      description: "Percent off, with an offer.",
      int: true,
      max: 100,
      min: 1,
      optional: true,
    }),
    emailKey: field.string({
      description:
        "One inbox, one key. With edition and route it's unique (db/entries.sql).",
    }),
    personalLine: field.text({
      description:
        "A line of Anderson's own in the result email; empty until he writes one.",
    }),
    resultSentAt: field.datetime({
      description: "When the result was emailed. After that nothing changes.",
      optional: true,
    }),
  },
  name: "giveaway-entries",
});

export type EntryData = DocumentData<typeof entries>;

/** An entry as the functions return it: plain JSON, with its id and date. */
export interface EntryRecord extends EntryData {
  createdAt: string;
  id: string;
}

export const toEntry = ({
  createdAt,
  data,
  id,
}: Pick<DataRecord<EntryData>, "createdAt" | "data" | "id">): EntryRecord => ({
  ...data,
  createdAt: createdAt.toISOString(),
  id,
});

/**
 * One inbox, one key: capitals never count, a "+tag" never counts, and Gmail
 * ignores dots.
 */
export const emailKey = (email: string) => {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  const [mailbox = ""] = local.split("+");
  const isGmail = domain === "gmail.com" || domain === "googlemail.com";

  return isGmail
    ? `${mailbox.replaceAll(".", "")}@gmail.com`
    : `${mailbox}@${domain}`;
};

/** "Tare Gems Ltd." and "tare gems ltd" are the same business. */
export const businessKey = (business: string) =>
  business.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "");
