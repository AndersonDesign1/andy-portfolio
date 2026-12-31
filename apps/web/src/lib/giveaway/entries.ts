import type { Client } from "pg";
import { z } from "zod";

import { EDITION } from "@/lib/giveaway/edition";
import { ROUTES } from "@/lib/giveaway/form";
import type { Route } from "@/lib/giveaway/form";
import { hashToken, newToken } from "@/lib/giveaway/tokens";

export const DECISIONS = ["undecided", "winner", "offer", "declined"] as const;

export type Decision = (typeof DECISIONS)[number];

export interface NewEntry {
  about: string;
  agreedTerms: string[];
  business: string;
  domain: string | null;
  domainPlan: "buy" | "have" | null;
  email: string;
  goal: string;
  maintenance: "no" | "unsure" | "yes" | null;
  name: string;
  offersOptIn: boolean;
  presence: string;
  route: Route;
  visitor: string;
}

/** Shared phone networks put many people behind one address, so this is loose. */
const ENTRIES_PER_HOUR = 20;

/** Confirmation emails one address can get, and how far apart. */
const MAX_CONFIRM_SENDS = 5;
const RESEND_AFTER = "2 minutes";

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
const businessKey = (business: string) =>
  business.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "");

const countRow = z.object({ count: z.coerce.number() });

export const tooManyEntries = async (client: Client, visitor: string) => {
  const { rows } = await client.query(
    `SELECT count(*) AS count FROM giveaway_entries
     WHERE visitor = $1 AND updated_at > now() - interval '1 hour'`,
    [visitor]
  );

  return countRow.parse(rows[0]).count >= ENTRIES_PER_HOUR;
};

/**
 * Saves an entry and returns the token for its confirmation link, or null when
 * no email should go out: this inbox has already confirmed, or was written to
 * moments ago. Sending the form again before confirming updates the entry.
 */
export const saveEntry = async (client: Client, entry: NewEntry) => {
  const { hash, token } = newToken();

  const { rowCount } = await client.query(
    `INSERT INTO giveaway_entries AS e (
       edition, email, email_key, name, business, business_key, presence,
       about, goal, domain_plan, domain, agreed_terms, offers_opt_in, visitor,
       confirm_token_hash, route, maintenance, confirm_sent_at, confirm_sends
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
       $15, $16, $17, now(), 1
     )
     ON CONFLICT (edition, route, email_key) DO UPDATE SET
       email = EXCLUDED.email, name = EXCLUDED.name,
       business = EXCLUDED.business, business_key = EXCLUDED.business_key,
       presence = EXCLUDED.presence, about = EXCLUDED.about,
       goal = EXCLUDED.goal, domain_plan = EXCLUDED.domain_plan,
       domain = EXCLUDED.domain, agreed_terms = EXCLUDED.agreed_terms,
       agreed_at = now(), offers_opt_in = EXCLUDED.offers_opt_in,
       visitor = EXCLUDED.visitor, maintenance = EXCLUDED.maintenance,
       confirm_token_hash = EXCLUDED.confirm_token_hash,
       confirm_sent_at = now(), confirm_sends = e.confirm_sends + 1,
       updated_at = now()
     WHERE e.confirmed_at IS NULL
       AND e.confirm_sends < ${MAX_CONFIRM_SENDS}
       AND e.confirm_sent_at < now() - interval '${RESEND_AFTER}'`,
    [
      EDITION,
      entry.email,
      emailKey(entry.email),
      entry.name,
      entry.business,
      businessKey(entry.business),
      entry.presence,
      entry.about,
      entry.goal,
      entry.domainPlan,
      entry.domain,
      entry.agreedTerms,
      entry.offersOptIn,
      entry.visitor,
      hash,
      entry.route,
      entry.maintenance,
    ]
  );

  return rowCount ? token : null;
};

/** Lets the same person try again at once when their email couldn't be sent. */
export const releaseConfirmation = async (client: Client, token: string) => {
  await client.query(
    `UPDATE giveaway_entries
     SET confirm_sent_at = '-infinity', confirm_sends = confirm_sends - 1
     WHERE confirm_token_hash = $1 AND confirmed_at IS NULL`,
    [hashToken(token)]
  );
};

const entryRow = z.object({
  about: z.string(),
  business: z.string(),
  confirmed_at: z.date().nullable(),
  created_at: z.date(),
  decision: z.enum(DECISIONS),
  discount: z.number().nullable(),
  domain: z.string().nullable(),
  domain_plan: z.enum(["have", "buy"]).nullable(),
  email: z.string(),
  goal: z.string(),
  id: z.string(),
  maintenance: z.enum(["yes", "no", "unsure"]).nullable(),
  name: z.string(),
  offers_opt_in: z.boolean(),
  personal_line: z.string(),
  presence: z.string(),
  result_sent_at: z.date().nullable(),
  route: z.enum(ROUTES),
});

export type Entry = z.infer<typeof entryRow>;

const listedRow = entryRow.extend({ same_business: z.boolean() });

export type ListedEntry = z.infer<typeof listedRow>;

const ENTRY_COLUMNS = Object.keys(entryRow.shape).join(", ");

export interface Confirmation {
  entry: Entry;
  /** False when the link had already been opened before. */
  first: boolean;
}

/** Marks an entry confirmed. Opening the link again is harmless. */
export const confirmEntry = async (
  client: Client,
  token: string
): Promise<Confirmation | null> => {
  const hash = hashToken(token);

  const updated = await client.query(
    `UPDATE giveaway_entries SET confirmed_at = now(), updated_at = now()
     WHERE confirm_token_hash = $1 AND confirmed_at IS NULL
     RETURNING ${ENTRY_COLUMNS}`,
    [hash]
  );

  if (updated.rowCount) {
    return { entry: entryRow.parse(updated.rows[0]), first: true };
  }

  const { rows } = await client.query(
    `SELECT ${ENTRY_COLUMNS} FROM giveaway_entries
     WHERE confirm_token_hash = $1`,
    [hash]
  );

  return rows.length > 0
    ? { entry: entryRow.parse(rows[0]), first: false }
    : null;
};

/** Every entry in this giveaway, newest first. */
export const listEntries = async (client: Client): Promise<ListedEntry[]> => {
  const { rows } = await client.query(
    `SELECT ${ENTRY_COLUMNS},
       count(*) OVER (PARTITION BY route, business_key) > 1 AS same_business
     FROM giveaway_entries WHERE edition = $1
     ORDER BY created_at DESC`,
    [EDITION]
  );

  return z.array(listedRow).parse(rows);
};

/** Saves what I've decided. Does nothing once the result has been emailed. */
export const decideEntry = async (
  client: Client,
  {
    decision,
    discount,
    id,
    personalLine,
  }: {
    decision: Decision;
    discount: number | null;
    id: string;
    personalLine: string;
  }
) => {
  const { rowCount } = await client.query(
    `UPDATE giveaway_entries
     SET decision = $2, discount = $3, personal_line = $4, updated_at = now()
     WHERE id = $1 AND confirmed_at IS NOT NULL AND result_sent_at IS NULL
       AND ($2 <> 'offer' OR offers_opt_in)
       AND ($2 <> 'winner' OR route = 'free')`,
    [id, decision, discount, personalLine]
  );

  return Boolean(rowCount);
};

/**
 * Claims the one result email an entry can get, so two presses can't send two.
 * Returns the entry to write to, or null if there's nothing to send.
 */
export const claimResult = async (client: Client, id: string) => {
  const { rows } = await client.query(
    `UPDATE giveaway_entries SET result_sent_at = now(), updated_at = now()
     WHERE id = $1 AND result_sent_at IS NULL AND confirmed_at IS NOT NULL
       AND decision <> 'undecided'
       AND (decision <> 'offer' OR (offers_opt_in AND discount IS NOT NULL))
     RETURNING ${ENTRY_COLUMNS}`,
    [id]
  );

  return rows.length > 0 ? entryRow.parse(rows[0]) : null;
};

export const releaseResult = async (client: Client, id: string) => {
  await client.query(
    "UPDATE giveaway_entries SET result_sent_at = NULL WHERE id = $1",
    [id]
  );
};
