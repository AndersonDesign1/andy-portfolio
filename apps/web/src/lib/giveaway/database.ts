import { Client } from "pg";

import { getGiveawayDatabaseUrl } from "@/lib/env";
import { hyperdriveUrl } from "@/lib/giveaway/hyperdrive";

/**
 * Runs `work` on one connection and closes it. A Worker can't keep a
 * connection between requests; Hyperdrive holds the real pool, so opening one
 * here is cheap. Without the binding (a preview, or another host) it connects
 * straight to GIVEAWAY_DATABASE_URL.
 */
export const withDatabase = async <T>(
  work: (client: Client) => Promise<T>
): Promise<T> => {
  const client = new Client({
    connectionString: hyperdriveUrl() ?? getGiveawayDatabaseUrl(),
    connectionTimeoutMillis: 10_000,
  });

  await client.connect();

  try {
    return await work(client);
  } finally {
    await client.end();
  }
};
