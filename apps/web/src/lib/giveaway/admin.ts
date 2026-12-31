import type { AstroCookies } from "astro";
import type { Client } from "pg";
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
export const createSignInToken = async (client: Client) => {
  await client.query(
    "DELETE FROM giveaway_admin_tokens WHERE expires_at < now() - interval '1 day'"
  );

  const { rows } = await client.query(
    `SELECT count(*) AS count FROM giveaway_admin_tokens
     WHERE kind = 'link' AND created_at > now() - interval '1 hour'`
  );

  if (countRow.parse(rows[0]).count >= LINKS_PER_HOUR) {
    return null;
  }

  const { hash, token } = newToken();

  await client.query(
    `INSERT INTO giveaway_admin_tokens (token_hash, kind, expires_at)
     VALUES ($1, 'link', now() + interval '${LINK_MINUTES} minutes')`,
    [hash]
  );

  return token;
};

/** Swaps a link's token for a session cookie. Each link works once. */
export const signIn = async (
  client: Client,
  cookies: AstroCookies,
  linkToken: string,
  secure: boolean
) => {
  const used = await client.query(
    `UPDATE giveaway_admin_tokens SET expires_at = now()
     WHERE token_hash = $1 AND kind = 'link' AND expires_at > now()`,
    [hashToken(linkToken)]
  );

  if (!used.rowCount) {
    return false;
  }

  const { hash, token } = newToken();

  await client.query(
    `INSERT INTO giveaway_admin_tokens (token_hash, kind, expires_at)
     VALUES ($1, 'session', now() + interval '${SESSION_DAYS} days')`,
    [hash]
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

export const isSignedIn = async (client: Client, cookies: AstroCookies) => {
  const token = cookies.get(COOKIE)?.value;

  if (!token) {
    return false;
  }

  const { rowCount } = await client.query(
    `SELECT 1 FROM giveaway_admin_tokens
     WHERE token_hash = $1 AND kind = 'session' AND expires_at > now()`,
    [hashToken(token)]
  );

  return Boolean(rowCount);
};

/** Whether there's a session cookie at all, before asking the database. */
export const hasSessionCookie = (cookies: AstroCookies) => cookies.has(COOKIE);

export const signOut = async (client: Client, cookies: AstroCookies) => {
  const token = cookies.get(COOKIE)?.value;
  cookies.delete(COOKIE, { path: "/" });

  if (token) {
    await client.query(
      "DELETE FROM giveaway_admin_tokens WHERE token_hash = $1",
      [hashToken(token)]
    );
  }
};
