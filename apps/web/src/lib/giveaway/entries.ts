/**
 * The site's side of the giveaway's entries. They're kept by Graft, and only
 * its functions touch them: see packages/giveaway.
 */
import { giveaway, visitor } from "@andy-portfolio/giveaway";
import type {
  DECISIONS,
  EntryRecord,
  FunctionActor,
} from "@andy-portfolio/giveaway";
import type { Database } from "@usegraft/core/db";

import { EDITION } from "@/lib/giveaway/edition";
import type { Route } from "@/lib/giveaway/form";
import { hashToken, newToken } from "@/lib/giveaway/tokens";

export { DECISIONS } from "@andy-portfolio/giveaway";

export type Decision = (typeof DECISIONS)[number];

export type Entry = EntryRecord;

export interface ListedEntry extends Entry {
  /** Another entry on the same route names the same business. */
  sameBusiness: boolean;
}

export interface NewEntry {
  about: string;
  agreedTerms: string[];
  business: string;
  domain?: string;
  domainPlan?: "buy" | "have";
  email: string;
  goal: string;
  maintenance?: "no" | "unsure" | "yes";
  name: string;
  offersOptIn: boolean;
  presence: string;
  route: Route;
}

/** For someone opening the link in their email: the token is what's checked. */
const LINK = visitor("link");

/**
 * Saves an entry. `token` is for its confirmation link, and only goes with
 * "saved": any other outcome changed nothing, and no email should go out.
 * Sending the form again before confirming updates the entry.
 */
export const saveEntry = async (
  db: Database,
  visitorKey: string,
  entry: NewEntry
) => {
  const { hash, token } = newToken();

  const { outcome } = await giveaway(db, visitor(visitorKey)).saveEntry({
    ...entry,
    edition: EDITION,
    tokenHash: hash,
  });

  return { outcome, token };
};

/** Lets the same person try again at once when their email couldn't be sent. */
export const releaseConfirmation = (db: Database, token: string) =>
  giveaway(db, LINK).releaseConfirmation({ tokenHash: hashToken(token) });

export interface Confirmation {
  entry: Entry;
  /** False when the link had already been opened before. */
  first: boolean;
}

/** Marks an entry confirmed. Opening the link again is harmless. */
export const confirmEntry = (
  db: Database,
  token: string
): Promise<Confirmation | null> =>
  giveaway(db, LINK).confirmEntry({ tokenHash: hashToken(token) });

const sameName = ({ businessKey, route }: Entry) => `${route}/${businessKey}`;

/** Every entry in this giveaway, newest first, and how many can't be read. */
export const listEntries = async (
  db: Database,
  owner: FunctionActor
): Promise<{ entries: ListedEntry[]; unreadable: number }> => {
  const { entries, unreadable } = await giveaway(db, owner).listEntries({
    edition: EDITION,
  });

  const names = Map.groupBy(entries, sameName);

  return {
    entries: entries.map((entry) => ({
      ...entry,
      sameBusiness: (names.get(sameName(entry))?.length ?? 0) > 1,
    })),
    unreadable,
  };
};

/** Saves what I've decided. False once the result has been emailed. */
export const decideEntry = async (
  db: Database,
  owner: FunctionActor,
  decision: {
    decision: Decision;
    discount?: number;
    id: string;
    personalLine: string;
  }
) => {
  const { saved } = await giveaway(db, owner).decideEntry(decision);

  return saved;
};

/**
 * Claims the one result email an entry can get, so two presses can't send two.
 * Returns the entry to write to, or null if there's nothing to send.
 */
export const claimResult = (db: Database, owner: FunctionActor, id: string) =>
  giveaway(db, owner).claimResult({ id });

export const releaseResult = (db: Database, owner: FunctionActor, id: string) =>
  giveaway(db, owner).releaseResult({ id });
