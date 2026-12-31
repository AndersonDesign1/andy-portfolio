import { z } from "zod";

import { getTurnstileSecret } from "@/lib/env";
import { IS_PREVIEW } from "@/lib/giveaway/phase";

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Cloudflare's own secret for testing: it accepts only the test key's token. */
const TEST_SECRET = "1x0000000000000000000000000000000AA";

const verdictSchema = z.object({
  "error-codes": z.array(z.string()).optional(),
  success: z.boolean(),
});

/** Whether Cloudflare says a person sent this form. Each token works once. */
export const passedCheck = async (token: string, visitor: string) => {
  // Previews can be tried before they have a secret; the live site can't.
  const secret =
    getTurnstileSecret() ??
    (IS_PREVIEW || import.meta.env.DEV ? TEST_SECRET : undefined);

  if (!secret) {
    throw new Error("TURNSTILE_SECRET_KEY isn't set");
  }

  const response = await fetch(VERIFY, {
    body: new URLSearchParams({ remoteip: visitor, response: token, secret }),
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
