/**
 * Everything that can be done with an entry. Each function names the scope it
 * needs, reads included, because Graft lets anyone call a query without one.
 */
import {
  defineFunction,
  field,
  insertRecord,
  listRecords,
  updateRecord,
} from "@usegraft/core";
import type { FunctionActor, RecordContext } from "@usegraft/core";
import { and, dataRecords, desc, eq, sql } from "@usegraft/db";

import {
  DECISIONS,
  answers,
  businessKey,
  emailKey,
  entries,
  toEntry,
} from "./entry.ts";
import type { EntryData, EntryRecord } from "./entry.ts";
import { ENTER, OWN } from "./scopes.ts";

const needs =
  (scope: string) =>
  ({ actor }: { actor: FunctionActor }) =>
    actor.scopes.includes(scope);

/** Confirmation emails one inbox can get, and how far apart. */
const MAX_CONFIRM_SENDS = 5;
const RESEND_AFTER_MS = 2 * 60 * 1000;

const UNIQUE_VIOLATION = "23505";

/** The driver's error, or that error wrapped in the query builder's own. */
const isUniqueViolation = (error: Error): boolean =>
  ("code" in error && error.code === UNIQUE_VIOLATION) ||
  (error.cause instanceof Error && isUniqueViolation(error.cause));

/**
 * Changes one entry while holding its row, so two requests at once can't both
 * act on what they read. `change` returns what to change, or null to leave it.
 */
const changeEntry = (
  context: RecordContext,
  id: string,
  change: (entry: EntryData) => Partial<EntryData> | null
): Promise<EntryRecord | null> =>
  context.db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(dataRecords)
      .where(
        and(
          eq(dataRecords.id, id),
          eq(dataRecords.branchId, context.branch),
          eq(dataRecords.collection, entries.name)
        )
      )
      .limit(1)
      .for("update");

    const patch = row && change(entries.schema.parse(row.data));

    return patch
      ? toEntry(await updateRecord({ ...context, db: tx }, entries, id, patch))
      : null;
  });

const findEntry = async (
  context: RecordContext,
  match: Record<string, string>
) => {
  const [found] = await listRecords(context, entries, { limit: 1, match });

  return found;
};

const now = () => new Date().toISOString();

export type SaveOutcome = "confirmed" | "saved" | "used-up" | "waiting";

/** What sending the form again does to an entry that's already there. */
const outcomeFor = ({
  confirmSends,
  confirmSentAt,
  confirmedAt,
}: EntryData): SaveOutcome => {
  if (confirmedAt) {
    return "confirmed";
  }

  if (confirmSends >= MAX_CONFIRM_SENDS) {
    return "used-up";
  }

  return confirmSentAt &&
    Date.now() - Date.parse(confirmSentAt) <= RESEND_AFTER_MS
    ? "waiting"
    : "saved";
};

const id = field.string({ description: "The entry's id." });

const tokenHash = field.string({
  description: "Hash of the confirmation link's token.",
});

export const saveEntry = defineFunction({
  access: needs(ENTER),
  description:
    "Save an entry. Sending the form again before confirming updates it.",
  handler: async (context): Promise<{ outcome: SaveOutcome }> => {
    const { tokenHash: confirmTokenHash, ...answered } = context.input;

    const key = {
      edition: answered.edition,
      emailKey: emailKey(answered.email),
      route: answered.route,
    };

    const sent = {
      ...answered,
      agreedAt: now(),
      businessKey: businessKey(answered.business),
      confirmSentAt: now(),
      confirmTokenHash,
      // Left out this time means gone, not kept from last time.
      domain: answered.domain,
      domainPlan: answered.domainPlan,
      emailKey: key.emailKey,
      maintenance: answered.maintenance,
    };

    if (!(await findEntry(context, key))) {
      try {
        await insertRecord(context, entries, {
          ...sent,
          confirmSends: 1,
          decision: "undecided",
          personalLine: "",
        });

        return { outcome: "saved" };
      } catch (error) {
        // The same person's other tab got there first; carry on with theirs.
        if (!(error instanceof Error && isUniqueViolation(error))) {
          throw error;
        }
      }
    }

    const earlier = await findEntry(context, key);

    // Read and answered under the row's lock, so it's what the change saw.
    let outcome: SaveOutcome = "saved";

    if (earlier) {
      await changeEntry(context, earlier.id, (entry) => {
        outcome = outcomeFor(entry);

        return outcome === "saved"
          ? { ...sent, confirmSends: entry.confirmSends + 1 }
          : null;
      });
    }

    return { outcome };
  },
  input: { ...answers, tokenHash },
  kind: "mutation",
  name: "giveaway_save_entry",
  // Per visitor. Shared phone networks put many people behind one address, so
  // this is loose.
  rateLimit: { limit: 20, windowSeconds: 60 * 60 },
  returns:
    "outcome: saved when a link should go out. Otherwise nothing changed: this inbox has confirmed, was written to moments ago (waiting), or has had every link it can get (used-up).",
});

export const releaseConfirmation = defineFunction({
  access: needs(ENTER),
  description:
    "Let the same person try again at once when their email couldn't be sent.",
  handler: async (context) => {
    const found = await findEntry(context, {
      confirmTokenHash: context.input.tokenHash,
    });

    const released =
      found &&
      (await changeEntry(context, found.id, (entry) =>
        entry.confirmedAt
          ? null
          : {
              confirmSends: Math.max(0, entry.confirmSends - 1),
              confirmSentAt: undefined,
            }
      ));

    return { released: Boolean(released) };
  },
  input: { tokenHash },
  kind: "mutation",
  name: "giveaway_release_confirmation",
});

export const confirmEntry = defineFunction({
  access: needs(ENTER),
  description:
    "Mark an entry confirmed. Opening the link again changes nothing.",
  handler: async (context) => {
    const found = await findEntry(context, {
      confirmTokenHash: context.input.tokenHash,
    });

    if (!found) {
      return null;
    }

    const confirmed = await changeEntry(context, found.id, (entry) =>
      entry.confirmedAt ? null : { confirmedAt: now() }
    );

    return { entry: confirmed ?? toEntry(found), first: Boolean(confirmed) };
  },
  input: { tokenHash },
  kind: "mutation",
  name: "giveaway_confirm_entry",
  returns: "The entry, and whether this was the first time; null if unknown.",
});

export const listEntries = defineFunction({
  access: needs(OWN),
  description: "Every entry in one giveaway, newest first.",
  // Straight from the table: listRecords stops at 500 with no next page, and
  // an entry left off the list would never be read.
  handler: async ({ branch, db, input }) => {
    const rows = await db
      .select()
      .from(dataRecords)
      .where(
        and(
          eq(dataRecords.branchId, branch),
          eq(dataRecords.collection, entries.name),
          sql`${dataRecords.data}->>'edition' = ${input.edition}`
        )
      )
      .orderBy(desc(dataRecords.createdAt));

    // One record that doesn't fit the schema mustn't hide everyone else's.
    const read = rows.map(({ createdAt, data, id: entryId }) => {
      const parsed = entries.schema.safeParse(data);

      return parsed.success
        ? toEntry({ createdAt, data: parsed.data, id: entryId })
        : null;
    });

    const readable = read.filter((entry) => entry !== null);

    return { entries: readable, unreadable: read.length - readable.length };
  },
  input: { edition: answers.edition },
  kind: "query",
  name: "giveaway_list_entries",
  returns: "The entries, and how many more couldn't be read.",
});

export const decideEntry = defineFunction({
  access: needs(OWN),
  description:
    "Save a decision. Refused once the result has been emailed, or for an offer nobody asked to be emailed.",
  handler: async (context) => {
    const { decision, discount, id: entryId, personalLine } = context.input;

    const saved = await changeEntry(context, entryId, (entry) => {
      const allowed =
        entry.confirmedAt &&
        !entry.resultSentAt &&
        (decision !== "offer" || entry.offersOptIn) &&
        (decision !== "winner" || entry.route === "free");

      return allowed ? { decision, discount, personalLine } : null;
    });

    return { saved: Boolean(saved) };
  },
  input: {
    decision: field.select({ options: DECISIONS }),
    discount: field.number({ int: true, max: 100, min: 1, optional: true }),
    id,
    personalLine: field.text(),
  },
  kind: "mutation",
  name: "giveaway_decide_entry",
});

export const claimResult = defineFunction({
  access: needs(OWN),
  description:
    "Claim the one result email an entry can get, so two presses can't send two.",
  handler: (context) =>
    changeEntry(context, context.input.id, (entry) => {
      const offerReady = entry.offersOptIn && entry.discount;

      const ready =
        entry.confirmedAt &&
        !entry.resultSentAt &&
        entry.decision !== "undecided" &&
        (entry.decision !== "offer" || offerReady);

      return ready ? { resultSentAt: now() } : null;
    }),
  input: { id },
  kind: "mutation",
  name: "giveaway_claim_result",
  returns: "The entry to write to, or null when there's nothing to send.",
});

export const releaseResult = defineFunction({
  access: needs(OWN),
  description: "Give the result email back when it couldn't be sent.",
  handler: async (context) => {
    const released = await changeEntry(context, context.input.id, () => ({
      resultSentAt: undefined,
    }));

    return { released: Boolean(released) };
  },
  input: { id },
  kind: "mutation",
  name: "giveaway_release_result",
});
