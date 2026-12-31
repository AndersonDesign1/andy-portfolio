import { z } from "astro/zod";
import { ActionError, defineAction } from "astro:actions";
import type { ActionAPIContext } from "astro:actions";

import { CONDITIONS } from "@/data/giveaway";
import { getResendEnv } from "@/lib/env";
import { createSignInToken, isSignedIn, signOut } from "@/lib/giveaway/admin";
import { withDatabase } from "@/lib/giveaway/database";
import { confirmMail, resultMail, signInMail } from "@/lib/giveaway/emails";
import {
  DECISIONS,
  claimResult,
  decideEntry,
  releaseConfirmation,
  releaseResult,
  saveEntry,
  tooManyEntries,
} from "@/lib/giveaway/entries";
import { currentPhase } from "@/lib/giveaway/phase";
import { ownerEmail, sendMail } from "@/lib/giveaway/send-mail";
import { visitorKey } from "@/lib/giveaway/tokens";

const TROUBLE = "That didn't go through. Please try again in a minute.";

/** Runs `work`; anything unexpected is logged, and they see a plain message. */
const guarded = async <T>(label: string, work: () => Promise<T>) => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ActionError) {
      throw error;
    }

    console.error(`[giveaway] ${label}`, error);
    throw new ActionError({ code: "INTERNAL_SERVER_ERROR", message: TROUBLE });
  }
};

const requireOpen = () => {
  if (currentPhase() !== "open") {
    throw new ActionError({
      code: "FORBIDDEN",
      message: "The giveaway isn't taking entries.",
    });
  }
};

/** Runs `work` for me alone: every dashboard action goes through here. */
const asOwner = <T>(
  context: ActionAPIContext,
  work: Parameters<typeof withDatabase<T>>[0]
) =>
  guarded("dashboard", () =>
    withDatabase(async (client) => {
      if (!(await isSignedIn(client, context.cookies))) {
        throw new ActionError({
          code: "UNAUTHORIZED",
          message: "Sign in again to do that.",
        });
      }

      return work(client);
    })
  );

const text = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, "That's a little too long.");

const enter = defineAction({
  accept: "form",
  handler: (input, context) => {
    requireOpen();

    if (input.projectMilestone) {
      throw new ActionError({ code: "BAD_REQUEST", message: TROUBLE });
    }

    return guarded("entry", () =>
      withDatabase(async (client) => {
        const { RESEND_API_KEY } = getResendEnv();
        const visitor = visitorKey(context.clientAddress, RESEND_API_KEY);

        if (await tooManyEntries(client, visitor)) {
          throw new ActionError({
            code: "TOO_MANY_REQUESTS",
            message: "Too many entries from here. Please try again in an hour.",
          });
        }

        const token = await saveEntry(client, {
          about: input.about,
          agreedTerms: CONDITIONS.map((condition) => condition.agree),
          business: input.business,
          domain: input.domain || null,
          domainPlan: input.domainPlan,
          email: input.email,
          goal: input.goal,
          name: input.name,
          offersOptIn: input.offers,
          presence: input.presence,
          visitor,
        });

        // The answer is the same whether or not an email goes out, so the
        // form never tells a stranger who has entered.
        if (token) {
          const link = new URL("/giveaway/confirm", context.url.origin);
          link.searchParams.set("token", token);

          try {
            await sendMail(
              input.email,
              confirmMail(input.name, link.href),
              `giveaway-confirm/${token.slice(0, 24)}`
            );
          } catch (error) {
            await releaseConfirmation(client, token);
            throw error;
          }
        }

        return { email: input.email };
      })
    );
  },
  input: z
    .object({
      about: text(40, 2000, "Tell me a bit more about what you do."),
      agreed: z.coerce.number().refine((count) => count === CONDITIONS.length, {
        message: "Agree to every condition first.",
      }),
      business: text(2, 120, "What's the business called?"),
      domain: z.string().trim().max(120).optional(),
      domainPlan: z.enum(["have", "buy"], {
        message: "Tell me about your domain.",
      }),
      email: z.email("Check your email address.").max(254),
      /** Without a domain yet, they have to say they're getting one. */
      gettingDomain: z.boolean().default(false),
      goal: text(20, 2000, "Tell me why you need a website."),
      name: text(2, 100, "What's your name?"),
      offers: z.boolean().default(false),
      presence: text(3, 300, "Where can I find the business right now?"),
      /** The honeypot: people never see it, and bots fill it in. */
      projectMilestone: z.string().optional(),
    })
    .refine((entry) => entry.domainPlan === "buy" || Boolean(entry.domain), {
      message: "What's your domain?",
      path: ["domain"],
    })
    .refine((entry) => entry.domainPlan === "have" || entry.gettingDomain, {
      message: "Tick the box to say you're getting a domain.",
      path: ["gettingDomain"],
    }),
});

const requestSignIn = defineAction({
  accept: "form",
  handler: ({ email }, context) =>
    guarded("sign-in", async () => {
      // Any other address gets the same answer, and no email.
      if (email.toLowerCase() !== ownerEmail().toLowerCase()) {
        return { ok: true };
      }

      const token = await withDatabase(createSignInToken);

      if (token) {
        const link = new URL("/giveaway/admin/sign-in", context.url.origin);
        link.searchParams.set("token", token);

        await sendMail(
          ownerEmail(),
          signInMail(link.href),
          `giveaway-sign-in/${token.slice(0, 24)}`
        );
      }

      return { ok: true };
    }),
  input: z.object({ email: z.string().trim().max(254) }),
});

const leave = defineAction({
  accept: "form",
  handler: (_input, context) =>
    guarded("sign-out", async () => {
      await withDatabase((client) => signOut(client, context.cookies));

      return { ok: true };
    }),
});

const decide = defineAction({
  accept: "form",
  handler: (input, context) =>
    asOwner(context, async (client) => {
      if (input.decision === "offer" && !input.discount) {
        throw new ActionError({
          code: "BAD_REQUEST",
          message: "Add the discount, from 1 to 100.",
        });
      }

      const saved = await decideEntry(client, {
        decision: input.decision,
        discount: input.decision === "offer" ? (input.discount ?? null) : null,
        id: input.id,
        personalLine: input.personalLine ?? "",
      });

      if (!saved) {
        throw new ActionError({
          code: "CONFLICT",
          message: "That entry can't be changed any more.",
        });
      }

      return { id: input.id };
    }),
  input: z.object({
    decision: z.enum(DECISIONS),
    discount: z.number().int().min(1).max(100).nullish(),
    id: z.uuid(),
    personalLine: z.string().trim().max(600).nullish(),
  }),
});

const sendResult = defineAction({
  accept: "form",
  handler: ({ id }, context) =>
    asOwner(context, async (client) => {
      const entry = await claimResult(client, id);
      const mail = entry && resultMail(entry);

      if (!mail) {
        throw new ActionError({
          code: "CONFLICT",
          message: "There's no email to send for that entry.",
        });
      }

      try {
        await sendMail(entry.email, mail, `giveaway-result/${id}`);
      } catch (error) {
        await releaseResult(client, id);
        throw error;
      }

      return { id };
    }),
  input: z.object({ id: z.uuid() }),
});

export const giveawayActions = {
  decide,
  enter,
  leave,
  requestSignIn,
  sendResult,
};
