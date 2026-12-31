import { createHash, createHmac, randomBytes } from "node:crypto";

/** A secret for a link or a cookie. Only its hash is ever stored. */
export const newToken = () => {
  const token = randomBytes(32).toString("base64url");

  return { hash: hashToken(token), token };
};

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Tells one visitor's entries apart without keeping their address. */
export const visitorKey = (ip: string, secret: string) =>
  createHmac("sha256", secret)
    .update(`giveaway:${ip}`)
    .digest("hex")
    .slice(0, 32);
