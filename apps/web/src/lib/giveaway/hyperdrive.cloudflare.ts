import { env } from "cloudflare:workers";

/** Hyperdrive's address for the database; absent until the binding is added. */
export const hyperdriveUrl = (): string | undefined =>
  env.GIVEAWAY_DB?.connectionString;
