import { createDb, createHyperdriveDb } from "@usegraft/core/db";
import type { Database } from "@usegraft/core/db";

import { getGiveawayDatabaseUrl } from "@/lib/env";
import { hyperdriveUrl } from "@/lib/giveaway/hyperdrive";

/**
 * Runs `work` on Graft's client for the giveaway's database, then closes it. A
 * Worker can't keep a connection between requests; Hyperdrive holds the real
 * pool, so opening one here is cheap. Without the binding (local work, or
 * another host) it connects straight to GIVEAWAY_DATABASE_URL.
 */
export const withDatabase = async <T>(
  work: (db: Database) => Promise<T>
): Promise<T> => {
  const pooled = hyperdriveUrl();

  const { close, db } = pooled
    ? createHyperdriveDb(pooled)
    : createDb(getGiveawayDatabaseUrl());

  try {
    return await work(db);
  } finally {
    await close();
  }
};
