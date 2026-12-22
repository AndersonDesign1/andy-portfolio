import { createHmac, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import type { PostgresBudgetStore } from "@andy-portfolio/ai-tutor/postgres-budget";
import { z } from "zod";

/**
 * Per-visitor limits for the public tutor, shared by every serverless
 * instance through Postgres. Visitors are identified by an HMAC of their IP
 * keyed with a server secret, so no raw (or reversible) address is stored.
 * Expired windows are pruned on a small share of requests.
 */
export const RATE_LIMITS = [
  { max: 8, name: "minute", seconds: 60 },
  { max: 60, name: "hour", seconds: 3600 },
] as const;

/**
 * Each window is counted in this many equal slices, and a request is allowed
 * only if the current slice plus that many before it are under the limit. Any
 * minute (or hour) you pick fits inside those slices, so the limit can't be
 * doubled by sending just before and just after a window starts.
 */
const SLICES = 6;

/** With its extra slice, an hour still fits inside the 2-hour prune below. */
const MAX_WINDOW_SECONDS = 60 * 60;

/** One limit window, at most an hour long. */
export interface RateLimitWindow {
  max: number;
  name: string;
  seconds: number;
}

const RATE_LIMIT_TABLE_SQL = `CREATE TABLE IF NOT EXISTS tutor_rate_limit (
  visitor text NOT NULL,
  window_name text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor, window_name, window_start)
)`;

/** One row per counted request, so a retried increment can't count it twice. */
const CLAIM_TABLE_SQL = `CREATE TABLE IF NOT EXISTS tutor_rate_limit_claim (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
)`;

/** Lets the sampled cleanup delete old claims without scanning the table. */
const CLAIM_INDEX_SQL =
  "CREATE INDEX IF NOT EXISTS tutor_rate_limit_claim_created_at ON tutor_rate_limit_claim (created_at)";

const RATE_LIMIT_INDEX_SQL =
  "CREATE INDEX IF NOT EXISTS tutor_rate_limit_window_start ON tutor_rate_limit (window_start)";

/** Rows older than the longest window are dead; about 1 in 50 requests deletes them. */
const PRUNE_SQL =
  "DELETE FROM tutor_rate_limit WHERE window_start < now() - interval '2 hours'";

const PRUNE_CLAIMS_SQL =
  "DELETE FROM tutor_rate_limit_claim WHERE created_at < now() - interval '1 hour'";

const PRUNE_SHARE = 0.02;

let tableReady: Promise<unknown> | undefined;

/** `secret` is any server-only value (the route passes DATABASE_URL). */
export const visitorId = (ip: string, secret: string): string =>
  createHmac("sha256", secret)
    .update(`andy-tutor:${ip}`)
    .digest("hex")
    .slice(0, 32);

const createTable = async (store: PostgresBudgetStore) => {
  await store.sql.query(RATE_LIMIT_TABLE_SQL);
  await store.sql.query(RATE_LIMIT_INDEX_SQL);
  await store.sql.query(CLAIM_TABLE_SQL);
  await store.sql.query(CLAIM_INDEX_SQL);
};

/** Create the table once per instance; a failed attempt is retried next time. */
const ensureTable = async (store: PostgresBudgetStore) => {
  if (tableReady) {
    return tableReady;
  }

  tableReady = createTable(store);

  try {
    await tableReady;
  } catch (error) {
    tableReady = undefined;
    throw error;
  }
};

export interface RateLimitResult {
  allowed: boolean;
  /** Takes this request back out of the count, e.g. when what it paid for failed. Never throws. */
  refund: () => Promise<void>;
  retryAfterSeconds: number;
}

/** Neon's HTTP driver occasionally drops a request ("fetch failed"); one retry covers it. */
const RETRY_DELAY_MS = 300;

const SLICE_COLUMNS =
  "r.window_name, (extract(epoch FROM r.window_start) * 1000)::float8 AS starts_at, r.count";

/**
 * Counts one request in the current slice ($3) of every window, in ONE
 * statement (all or nothing), and only if its request id ($4) hasn't been
 * claimed yet. Returns that count and the earlier slices still in the window
 * (from $5), or no rows at all if the id was already claimed.
 */
const INCREMENT_SQL = `WITH claim AS (
  INSERT INTO tutor_rate_limit_claim (id) VALUES ($4::uuid)
  ON CONFLICT (id) DO NOTHING
  RETURNING id
), bumped AS (
  INSERT INTO tutor_rate_limit (visitor, window_name, window_start, count)
  SELECT $1, w.window_name, w.slice, 1
  FROM unnest($2::text[], $3::timestamptz[]) AS w(window_name, slice)
  WHERE EXISTS (SELECT 1 FROM claim)
  ON CONFLICT (visitor, window_name, window_start) DO UPDATE
  SET count = tutor_rate_limit.count + 1
  RETURNING window_name, window_start, count
)
SELECT ${SLICE_COLUMNS} FROM bumped r
UNION ALL
SELECT ${SLICE_COLUMNS}
FROM tutor_rate_limit r
JOIN unnest($2::text[], $3::timestamptz[], $5::timestamptz[])
  AS w(window_name, slice, oldest)
  ON r.window_name = w.window_name
  AND r.window_start >= w.oldest AND r.window_start <> w.slice
WHERE r.visitor = $1 AND EXISTS (SELECT 1 FROM claim)`;

/** The counts on their own, for a retry whose first attempt did go through. */
const READ_SQL = `SELECT ${SLICE_COLUMNS}
FROM tutor_rate_limit r
JOIN unnest($2::text[], $3::timestamptz[]) AS w(window_name, oldest)
  ON r.window_name = w.window_name AND r.window_start >= w.oldest
WHERE r.visitor = $1`;

const REFUND_SQL = `UPDATE tutor_rate_limit r
SET count = r.count - 1
FROM unnest($2::text[], $3::timestamptz[]) AS w(window_name, slice)
WHERE r.visitor = $1 AND r.window_name = w.window_name
  AND r.window_start = w.slice AND r.count > 0`;

const sliceRows = z.array(
  z.object({
    count: z.number().int(),
    starts_at: z.number(),
    window_name: z.string(),
  })
);

type SliceRow = z.infer<typeof sliceRows>[number];

/**
 * How long until `rows` (one window's slices, this request included) are
 * within `max`, in ms: 0 if they are now. Slices drop out oldest first, each
 * `leavesAfter` ms after it started.
 */
const waitFor = (rows: SliceRow[], max: number, leavesAfter: number) => {
  let left = 0;

  for (const row of rows) {
    left += row.count;
  }

  if (left <= max) {
    return 0;
  }

  for (const row of rows.toSorted((a, b) => a.starts_at - b.starts_at)) {
    left -= row.count;

    if (left <= max) {
      // At least a millisecond: this request is refused either way.
      return Math.max(1, row.starts_at + leavesAfter);
    }
  }

  return 1;
};

/** Runs `operation`, and once more after a short pause if it throws. */
const withRetry = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch {
    await sleep(RETRY_DELAY_MS);

    return operation();
  }
};

/**
 * Count this request in every window and report whether any limit is
 * exceeded. A refused request is taken back out, so trying again too early
 * doesn't make the wait longer. A second failure throws; routes turn that into
 * a 503 rather than letting it surface as an HTML 500.
 */
export const checkRateLimit = async (
  store: PostgresBudgetStore,
  visitor: string,
  limits: readonly RateLimitWindow[] = RATE_LIMITS
): Promise<RateLimitResult> => {
  // Counters older than the 2-hour prune are deleted, which would reset a
  // longer window partway through.
  if (limits.some((limit) => limit.seconds > MAX_WINDOW_SECONDS)) {
    throw new Error("Rate limit windows can be at most an hour long.");
  }

  const { sql } = store;
  await withRetry(() => ensureTable(store));

  const now = Date.now();

  // Best effort: a failed cleanup must not block the request.
  if (Math.random() < PRUNE_SHARE) {
    try {
      await sql.query(PRUNE_SQL);
      await sql.query(PRUNE_CLAIMS_SQL);
    } catch {
      // Retried on a later request.
    }
  }

  const windows = limits.map((limit) => {
    const sliceMs = (limit.seconds * 1000) / SLICES;
    const slice = Math.floor(now / sliceMs) * sliceMs;

    return { ...limit, oldest: slice - SLICES * sliceMs, slice, sliceMs };
  });

  const names = windows.map((w) => w.name);
  const slices = windows.map((w) => new Date(w.slice).toISOString());
  const oldest = windows.map((w) => new Date(w.oldest).toISOString());

  // Fixed before the first attempt, so a retry reuses it.
  const requestId = randomUUID();

  let rows = sliceRows.parse(
    await withRetry(() =>
      sql.query(INCREMENT_SQL, [visitor, names, slices, requestId, oldest])
    )
  );

  // Already claimed: the first attempt was counted but its reply was lost. A
  // fresh statement sees that count; the retried one may have missed it.
  if (rows.length === 0) {
    rows = sliceRows.parse(
      await withRetry(() => sql.query(READ_SQL, [visitor, names, oldest]))
    );
  }

  const waits = windows.map((w) =>
    waitFor(
      rows.filter((row) => row.window_name === w.name),
      w.max,
      (SLICES + 1) * w.sliceMs - now
    )
  );

  const refund = async () => {
    try {
      await sql.query(REFUND_SQL, [visitor, names, slices]);
    } catch (error) {
      console.error("[rate limit] refund failed", error);
    }
  };

  const wait = Math.max(0, ...waits);

  if (wait > 0) {
    await refund();
  }

  return {
    allowed: wait === 0,
    refund,
    retryAfterSeconds: Math.ceil(wait / 1000),
  };
};
