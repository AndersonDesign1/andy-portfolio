import { sql } from "@usegraft/db";
import type { Database } from "@usegraft/db";
import type { AstroCookies } from "astro";
import { z } from "zod";

import { hashToken, newToken } from "@/lib/giveaway/tokens";

/**
 * The dashboard's sign-in: a one-time link sent to my own inbox, and nothing
 * else. There's no password to leak, and typing any other address sends
 * nothing.
 */
const COOKIE = "giveaway_admin";
const LINK_MINUTES = 15;
const SESSION_DAYS = 14;
const LINKS_PER_HOUR = 5;

const countRow = z.object({ count: z.coerce.number() });

/** A new sign-in link's token, or null when too many were asked for. */
export const createSignInToken = async (db: Database) => {
  await db.execute(
    sql`DELETE FROM giveaway_admin_tokens
        WHERE expires_at < now() - interval '1 day'`
  );

  const [links] = await db.execute(
    sql`SELECT count(*) AS count FROM giveaway_admin_tokens
     WHERE kind = 'link' AND created_at > now() - interval '1 hour'`
  );

  if (countRow.parse(links).count >= LINKS_PER_HOUR) {
    return null;
  }

  const { hash, token } = newToken();

  await db.execute(
    sql`INSERT INTO giveaway_admin_tokens (token_hash, kind, expires_at)
        VALUES (${hash}, 'link', now() + make_interval(mins => ${LINK_MINUTES}::int))`
  );

  return token;
};

/** Swaps a link's token for a session cookie. Each link works once. */
export const signIn = async (
  db: Database,
  cookies: AstroCookies,
  linkToken: string,
  secure: boolean
) => {
  const used = await db.execute(
    sql`UPDATE giveaway_admin_tokens SET expires_at = now()
        WHERE token_hash = ${hashToken(linkToken)}
          AND kind = 'link' AND expires_at > now()
        RETURNING token_hash`
  );

  if (used.length === 0) {
    return false;
  }

  const { hash, token } = newToken();

  await db.execute(
    sql`INSERT INTO giveaway_admin_tokens (token_hash, kind, expires_at)
        VALUES (${hash}, 'session', now() + make_interval(days => ${SESSION_DAYS}::int))`
  );

  cookies.set(COOKIE, token, {
    httpOnly: true,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
    path: "/",
    sameSite: "lax",
    secure,
  });

  return true;
};

export const isSignedIn = async (db: Database, cookies: AstroCookies) => {
  const token = cookies.get(COOKIE)?.value;

  if (!token) {
    return false;
  }

  const sessions = await db.execute(
    sql`SELECT 1 FROM giveaway_admin_tokens
        WHERE token_hash = ${hashToken(token)}
          AND kind = 'session' AND expires_at > now()`
  );

  return sessions.length > 0;
};

/** Whether there's a session cookie at all, before asking the database. */
export const hasSessionCookie = (cookies: AstroCookies) => cookies.has(COOKIE);

export const signOut = async (db: Database, cookies: AstroCookies) => {
  const token = cookies.get(COOKIE)?.value;
  cookies.delete(COOKIE, { path: "/" });

  if (token) {
    await db.execute(
      sql`DELETE FROM giveaway_admin_tokens
          WHERE token_hash = ${hashToken(token)}`
    );
  }
};
