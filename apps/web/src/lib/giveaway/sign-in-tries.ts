/**
 * Slows down guessing at the dashboard's address. Tries are counted in the
 * database by visitor, so a reload, a new tab or cleared cookies change
 * nothing, and one visitor's tries never hold up another's.
 */
import { sql } from "@usegraft/core/db";
import type { Database } from "@usegraft/core/db";
import { z } from "zod";

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/** Seconds to wait after the 1st, 2nd, 3rd… wrong try. The last one repeats. */
const WAITS = [0, 0, MINUTE, 5 * MINUTE, 15 * MINUTE, HOUR, 24 * HOUR];

/** A minute apart, so each email's subject has a time of its own. */
const LINK_EVERY = MINUTE;
const LINKS_PER_HOUR = 10;

const waitRow = z.object({ wait: z.coerce.number() });

/** How many seconds this visitor still has to wait. */
export const waitLeft = async (db: Database, visitor: string) => {
  const [row] = await db.execute(
    sql`SELECT greatest(0, ceil(extract(epoch FROM wait_until - now()))) AS wait
        FROM giveaway_sign_in_tries
        WHERE visitor = ${visitor} AND wait_until IS NOT NULL`
  );

  return row ? waitRow.parse(row).wait : 0;
};

/** Counts a wrong try. Returns how many seconds they now have to wait. */
export const countWrongTry = async (db: Database, visitor: string) => {
  const waits = sql.raw(`ARRAY[${WAITS.join(", ")}]`);

  // Two days without one starts the count again.
  const [row] = await db.execute(
    sql`INSERT INTO giveaway_sign_in_tries AS tries (visitor, wrong, wrong_at)
        VALUES (${visitor}, 1, now())
        ON CONFLICT (visitor) DO UPDATE SET
          wrong = CASE
            WHEN tries.wrong_at > now() - interval '2 days' THEN tries.wrong + 1
            ELSE 1
          END,
          wrong_at = now(),
          wait_until = now() + make_interval(secs => (${waits})[
            CASE
              WHEN tries.wrong_at > now() - interval '2 days'
                THEN least(tries.wrong + 1, ${WAITS.length}::int)
              ELSE 1
            END
          ])
        RETURNING coalesce(
          ceil(extract(epoch FROM wait_until - now())), 0
        ) AS wait`
  );

  return waitRow.parse(row).wait;
};

/** True for one request a minute, so pressing twice sends one email. */
export const claimLink = async (db: Database, visitor: string) => {
  const claimed = await db.execute(
    sql`INSERT INTO giveaway_sign_in_tries AS tries (visitor, links, link_at)
        VALUES (${visitor}, 1, now())
        ON CONFLICT (visitor) DO UPDATE SET
          links = CASE
            WHEN tries.link_at > now() - interval '1 hour' THEN tries.links + 1
            ELSE 1
          END,
          link_at = now()
        WHERE tries.link_at IS NULL
          OR tries.link_at < now() - interval '1 hour'
          OR (tries.links < ${LINKS_PER_HOUR}::int
            AND tries.link_at < now() - make_interval(secs => ${LINK_EVERY}::int))
        RETURNING visitor`
  );

  return claimed.length > 0;
};

/** Lets them ask again at once when the email couldn't be sent. */
export const releaseLink = (db: Database, visitor: string) =>
  db.execute(
    sql`UPDATE giveaway_sign_in_tries SET link_at = NULL
        WHERE visitor = ${visitor}`
  );
