/**
 * Better Auth's tables for the giveaway's dashboard, made by
 * packages/giveaway/db/sign-in.sql.
 */
import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const moment = (name: string) => timestamp(name, { withTimezone: true });

const dates = {
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
};

export const user = pgTable("giveaway_auth_user", {
  ...dates,
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  id: text("id").primaryKey(),
  image: text("image"),
  name: text("name").notNull(),
});

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable("giveaway_auth_session", {
  ...dates,
  expiresAt: moment("expires_at").notNull(),
  id: text("id").primaryKey(),
  ipAddress: text("ip_address"),
  token: text("token").notNull().unique(),
  userAgent: text("user_agent"),
  userId: userId(),
});

export const account = pgTable("giveaway_auth_account", {
  ...dates,
  accessToken: text("access_token"),
  accessTokenExpiresAt: moment("access_token_expires_at"),
  accountId: text("account_id").notNull(),
  id: text("id").primaryKey(),
  idToken: text("id_token"),
  password: text("password"),
  providerId: text("provider_id").notNull(),
  refreshToken: text("refresh_token"),
  refreshTokenExpiresAt: moment("refresh_token_expires_at"),
  scope: text("scope"),
  userId: userId(),
});

export const verification = pgTable("giveaway_auth_verification", {
  ...dates,
  expiresAt: moment("expires_at").notNull(),
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
});

export const jwks = pgTable("giveaway_auth_jwks", {
  alg: text("alg"),
  createdAt: moment("created_at").notNull().defaultNow(),
  crv: text("crv"),
  expiresAt: moment("expires_at"),
  id: text("id").primaryKey(),
  privateKey: text("private_key").notNull(),
  publicKey: text("public_key").notNull(),
});
