import { createHash, createHmac, randomBytes } from "node:crypto";

/** A secret for a link or a cookie. Only its hash is ever stored. */
export const newToken = () => {
  const token = randomBytes(32).toString("base64url");

  return { hash: hashToken(token), token };
};

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** One home or phone holds a whole IPv6 /64, so its first half is the visitor. */
const network = (ip: string) =>
  ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;

/** Tells one visitor's entries apart without keeping their address. */
export const visitorKey = (ip: string, secret: string) =>
  createHmac("sha256", secret)
    .update(`giveaway:${network(ip)}`)
    .digest("hex")
    .slice(0, 32);
