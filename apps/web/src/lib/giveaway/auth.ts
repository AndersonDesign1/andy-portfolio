/**
 * The dashboard's sign-in. Better Auth emails a one-time link to the address
 * in CONTACT_EMAIL, keeps the session, and signs a short token for it. Graft
 * Auth checks that token and turns it into the actor the giveaway's functions
 * ask for. Nobody else can sign up, and there's no password.
 *
 * It all runs inside the site: none of Better Auth's own addresses are public.
 */
import { OWN } from "@andy-portfolio/giveaway";
import type { FunctionActor } from "@andy-portfolio/giveaway";
import { betterAuthIssuer, createActorResolver } from "@usegraft/core/auth";
import type { Database } from "@usegraft/core/db";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { isAPIError } from "better-auth/api";
import { getSessionCookie } from "better-auth/cookies";
import { betterAuth } from "better-auth/minimal";
import { jwt, magicLink } from "better-auth/plugins";

import { getAuthSecret } from "@/lib/env";
import * as tables from "@/lib/giveaway/auth-tables";
import { signInMail } from "@/lib/giveaway/emails";
import { ownerEmail, sendMail } from "@/lib/giveaway/send-mail";

const PREFIX = "giveaway";
const LINK_SECONDS = 15 * 60;
const SESSION_SECONDS = 14 * 24 * 60 * 60;

/** What a page or an action has to hand. */
interface Visit {
  request: Request;
  url: URL;
}

export const isOwner = (email: string) =>
  email.trim().toLowerCase() === ownerEmail().trim().toLowerCase();

/** One per request, because a Worker's database client is too. */
const authFor = (db: Database, { url }: Visit) =>
  betterAuth({
    advanced: {
      cookiePrefix: PREFIX,
      ipAddress: { disableIpTracking: true },
    },
    baseURL: url.origin,
    database: drizzleAdapter(db, { provider: "pg", schema: tables }),
    databaseHooks: {
      user: {
        create: {
          // The one account there can be. false refuses the rest.
          before: (user) =>
            Promise.resolve(isOwner(user.email) && { data: user }),
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: LINK_SECONDS,
        sendMagicLink: async ({ email, token }) => {
          if (!isOwner(email)) {
            throw new Error("Only the owner can be sent a sign-in link.");
          }

          const link = new URL("/giveaway/admin/sign-in", url.origin);
          link.searchParams.set("token", token);

          await sendMail(
            ownerEmail(),
            signInMail(link.href),
            `giveaway-sign-in/${token.slice(0, 24)}`
          );
        },
        storeToken: "hashed",
      }),
      jwt({
        disableSettingJwtHeader: true,
        jwt: {
          // Checked again each time, in case CONTACT_EMAIL has changed.
          definePayload: ({ user }) => ({
            scope: isOwner(user.email) ? OWN : "",
          }),
          expirationTime: "1m",
        },
      }),
    ],
    secret: getAuthSecret(),
    session: { expiresIn: SESSION_SECONDS },
    telemetry: { enabled: false },
  });

/** Emails the owner a link. Every link sent before it stops working. */
export const sendSignInLink = async (db: Database, visit: Visit) => {
  await db.delete(tables.verification);

  await authFor(db, visit).api.signInMagicLink({
    body: { email: ownerEmail(), name: "Anderson" },
    headers: visit.request.headers,
  });
};

/** Swaps a link's token for a session: its cookies, or null if it's no good. */
export const signIn = async (db: Database, visit: Visit, token: string) => {
  try {
    const { headers } = await authFor(db, visit).api.magicLinkVerify({
      headers: visit.request.headers,
      query: { token },
      returnHeaders: true,
    });

    return headers.getSetCookie();
  } catch (error) {
    // It answers a used or unknown link by redirecting to an error.
    if (isAPIError(error) && error.status === "FOUND") {
      return null;
    }

    throw error;
  }
};

/** Whether there's a session cookie at all, before asking the database. */
export const hasSessionCookie = ({ request }: Visit) =>
  Boolean(getSessionCookie(request, { cookiePrefix: PREFIX }));

/** The signed-in owner, as Graft knows them, or null for anyone else. */
export const ownerActor = async (
  db: Database,
  visit: Visit
): Promise<FunctionActor | null> => {
  if (!hasSessionCookie(visit)) {
    return null;
  }

  const { api } = authFor(db, visit);

  try {
    const { token } = await api.getToken({ headers: visit.request.headers });

    // The keys come straight from Better Auth. Fetching them from its address,
    // as the preset does, would be this Worker calling itself.
    const resolve = createActorResolver({
      issuers: [
        {
          ...betterAuthIssuer({ actorKind: "human", url: visit.url.origin }),
          jwks: await api.getJwks(),
        },
      ],
    });

    const actor = await resolve(
      new Request(visit.url, { headers: { authorization: `Bearer ${token}` } })
    );

    return actor.scopes.includes(OWN) ? actor : null;
  } catch (error) {
    if (isAPIError(error) && error.status === "UNAUTHORIZED") {
      return null;
    }

    throw error;
  }
};

/** Ends the session, and says which cookies to clear. */
export const signOut = async (db: Database, visit: Visit) => {
  const { headers } = await authFor(db, visit).api.signOut({
    headers: visit.request.headers,
    returnHeaders: true,
  });

  return headers.getSetCookie().map((cookie) => cookie.split("=", 1).join(""));
};
