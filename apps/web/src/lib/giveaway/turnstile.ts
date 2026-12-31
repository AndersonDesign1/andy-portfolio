import { z } from "zod";

import { getTurnstileSecret } from "@/lib/env";

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const verdictSchema = z.object({
  "error-codes": z.array(z.string()).optional(),
  success: z.boolean(),
});

/** Whether Cloudflare says a person sent this form. Each token works once. */
export const passedCheck = async (token: string, visitor: string) => {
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

  if (!verdict.success) {
    console.warn("[giveaway] turnstile", verdict["error-codes"]);
  }

  return verdict.success;
};
