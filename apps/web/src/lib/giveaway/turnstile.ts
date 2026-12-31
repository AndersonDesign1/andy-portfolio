import { z } from "zod";

import { TURNSTILE_ACTION } from "@/data/giveaway";
import { getTurnstileSecret } from "@/lib/env";

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Cloudflare's own limit; anything longer isn't one of its tokens. */
const MAX_TOKEN = 2048;

const verdictSchema = z.object({
  action: z.string().optional(),
  "error-codes": z.array(z.string()).optional(),
  hostname: z.string().optional(),
  success: z.boolean(),
});

/**
 * Whether Cloudflare says a person sent this form, on this site. Each token
 * works once, and anything that goes wrong here counts as not passing.
 */
export const passedCheck = async (
  token: string,
  { hostname, visitor }: { hostname: string; visitor: string }
) => {
  if (!token || token.length > MAX_TOKEN) {
    return false;
  }

  const response = await fetch(VERIFY, {
    body: new URLSearchParams({
      remoteip: visitor,
      response: token,
      secret: getTurnstileSecret(),
    }),
    method: "POST",
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Turnstile: ${response.status}`);
  }

  const verdict = verdictSchema.parse(await response.json());

  const passed =
    verdict.success &&
    verdict.action === TURNSTILE_ACTION &&
    verdict.hostname === hostname;

  if (!passed) {
    console.warn("[giveaway] turnstile", verdict);
  }

  return passed;
};

/**
 * Whether Cloudflare knows this site's secret. It answers a made-up token
 * differently when the secret itself is wrong, so nothing has to be shown.
 */
export const secretWorks = async () => {
  try {
    const response = await fetch(VERIFY, {
      body: new URLSearchParams({
        response: "not-a-token",
        secret: getTurnstileSecret(),
      }),
      method: "POST",
      signal: AbortSignal.timeout(4000),
    });

    if (response.status >= 500) {
      throw new Error(`Turnstile: ${response.status}`);
    }

    const { "error-codes": codes = [] } = verdictSchema.parse(
      await response.json()
    );

    return codes.includes("invalid-input-response");
  } catch (error) {
    console.error("[giveaway] turnstile secret", error);

    return false;
  }
};
