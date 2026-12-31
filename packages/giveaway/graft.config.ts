/**
 * The giveaway's entries, as a Graft project of its own. The site's words stay
 * in packages/content, which needs no database; entries change all day and are
 * other people's details, so these live in Postgres, in the giveaway's Neon
 * project, and only the functions in src/functions.ts read or write them.
 *
 * Nothing here is served to the web. The site calls the functions in its own
 * process (src/index.ts), so there's no address that lists entries.
 */
import { entries } from "./src/entry.ts";
import * as functions from "./src/functions.ts";

export const index = "postgres";

export const collections = { entries };

export { functions };
