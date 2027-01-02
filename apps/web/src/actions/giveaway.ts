import { GiveawayError } from "@andy-portfolio/giveaway";
import type { FunctionActor } from "@andy-portfolio/giveaway";
import type { Database } from "@usegraft/core/db";
import { z } from "astro/zod";
import { ActionError, defineAction } from "astro:actions";
import type { ActionAPIContext } from "astro:actions";

import { CONDITIONS, OPENS_ON, OPENS_TIME } from "@/data/giveaway";
import { getResendEnv } from "@/lib/env";
import {
  isOwner,
  ownerActor,
  sendSignInLink,
  signOut,
} from "@/lib/giveaway/auth";
import { giveawayNow } from "@/lib/giveaway/clock";
import { withDatabase } from "@/lib/giveaway/database";
import { receivedMail, resultMail } from "@/lib/giveaway/emails";
import {
  DECISIONS,
  claimResult,
  decideEntry,
  releaseConfirmation,
  releaseResult,
  saveEntry,
} from "@/lib/giveaway/entries";
import { ROUTES, problemsIn } from "@/lib/giveaway/form";
import { currentPhase } from "@/lib/giveaway/phase";
import { sendMail } from "@/lib/giveaway/send-mail";
import {
  claimLink,
  countWrongTry,
  releaseLink,
  waitLeft,
} from "@/lib/giveaway/sign-in-tries";
import { visitorKey } from "@/lib/giveaway/tokens";
import { passedCheck } from "@/lib/giveaway/turnstile";

const planSchema = z.enum(["buy", "have"]);

const maintenanceSchema = z.enum(["no", "unsure", "yes"]);

const TROUBLE = "That didn't go through. Please try again in a minute.";

/** Runs `work`; anything unexpected is logged, and they see a plain message. */
const guarded = async <T>(label: string, work: () => Promise<T>) => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ActionError) {
      throw error;
    }

    if (error instanceof GiveawayError && error.code === "RATE_LIMITED") {
      throw new ActionError({
        code: "TOO_MANY_REQUESTS",
        message: "Too many entries from here. Please try again in an hour.",
      });
    }

    console.error(`[giveaway] ${label}`, error);
    throw new ActionError({ code: "INTERNAL_SERVER_ERROR", message: TROUBLE });
  }
};

const requireOpen = (context: ActionAPIContext) => {
  const phase = currentPhase(giveawayNow(context));

  if (phase !== "open") {
    throw new ActionError({
      code: "FORBIDDEN",
      message:
        phase === "soon"
          ? `It isn't open yet. It opens on ${OPENS_ON} at ${OPENS_TIME}.`
          : "The giveaway isn't taking entries.",
    });
  }
};

/** Runs `work` for me alone: every dashboard action goes through here. */
const asOwner = <T>(
  context: ActionAPIContext,
  work: (db: Database, owner: FunctionActor) => Promise<T>
) =>
  guarded("dashboard", () =>
    withDatabase(async (db) => {
      const owner = await ownerActor(db, context);

      if (!owner) {
        throw new ActionError({
          code: "UNAUTHORIZED",
          message: "Sign in again to do that.",
        });
      }

      return work(db, owner);
    })
  );

/** A question left out reads as an empty answer, which problemsIn() catches. */
const answer = z
  .string()
  .nullish()
  .transform((value) => value?.trim() ?? "");

const enter = defineAction({
  accept: "form",
  handler: (input, context) => {
    requireOpen(context);

    if (input.projectMilestone) {
      throw new ActionError({ code: "BAD_REQUEST", message: TROUBLE });
    }

    return guarded("entry", async () => {
      if (
        !(await passedCheck(input.check, {
          hostname: context.url.hostname,
          visitor: context.clientAddress,
        }))
      ) {
        throw new ActionError({
          code: "FORBIDDEN",
          message: "The spam check didn't pass. Please send it again.",
        });
      }

      return withDatabase(async (db) => {
        const { RESEND_API_KEY } = getResendEnv();
        const visitor = visitorKey(context.clientAddress, RESEND_API_KEY);

        const free = input.route === "free";

        const { outcome, token } = await saveEntry(db, visitor, {
          about: input.about,
          agreedTerms: free
            ? CONDITIONS.map((condition) => condition.agree)
            : [],
          business: input.business,
          domain: free && input.domain ? input.domain : undefined,
          domainPlan: free ? planSchema.parse(input.domainPlan) : undefined,
          email: input.email,
          goal: input.goal,
          maintenance: free
            ? maintenanceSchema.parse(input.maintenance)
            : undefined,
          name: input.name,
          // Asking for a discount is asking to be emailed about one.
          offersOptIn: free ? input.offers === "yes" : true,
          presence: input.presence,
          route: input.route,
        });

        // The form says when an email has already been used, so people aren't
        // left waiting for a link. That also tells anyone who types someone
        // else's address, so it comes after the spam check and the hourly
        // limit, and says nothing about the earlier entry.
        if (outcome === "saved") {
          const link = new URL("/giveaway/confirm", context.url.origin);
          link.searchParams.set("token", token);

          try {
            await sendMail(
              input.email,
              receivedMail(input.route, input.name, link.href),
              `giveaway-confirm/${token.slice(0, 24)}`
            );
          } catch (error) {
            await releaseConfirmation(db, token);
            throw error;
          }
        }

        return { outcome };
      });
    });
  },
  input: z
    .object({
      about: answer,
      /** How many conditions they ticked; only the giveaway has any. */
      agreed: z.coerce.number().default(0),
      business: answer,
      /** Turnstile's token. */
      check: answer,
      domain: answer,
      domainPlan: answer,
      email: answer,
      gettingDomain: z.boolean().default(false),
      goal: answer,
      maintenance: answer,
      name: answer,
      offers: answer,
      presence: answer,
      /** The honeypot: people never see it, and bots fill it in. */
      projectMilestone: z.string().optional(),
      route: z.enum(ROUTES),
    })
    .superRefine((entry, context) => {
      for (const { message, question } of problemsIn(entry.route, entry)) {
        context.addIssue({ code: "custom", message, path: [question] });
      }

      if (!z.email().safeParse(entry.email).success) {
        context.addIssue({
          code: "custom",
          message: "That doesn't look like an email address.",
          path: ["email"],
        });
      }

      if (entry.route === "free" && entry.agreed !== CONDITIONS.length) {
        context.addIssue({
          code: "custom",
          message: "Agree to every condition first.",
          path: ["agreed"],
        });
      }
    }),
});

/** "Try again in 5 minutes." */
const tryAgainIn = (seconds: number) => {
  const minutes = Math.ceil(seconds / 60);

  const [count, unit] =
    minutes < 60 ? [minutes, "minute"] : [Math.ceil(minutes / 60), "hour"];

  return `Try again in ${count} ${unit}${count === 1 ? "" : "s"}.`;
};

const tooManyTries = (seconds: number) =>
  new ActionError({
    code: "TOO_MANY_REQUESTS",
    message: `Too many tries. ${tryAgainIn(seconds)}`,
  });

const requestSignIn = defineAction({
  accept: "form",
  handler: ({ email }, context) =>
    guarded("sign-in", () =>
      withDatabase(async (db) => {
        const { RESEND_API_KEY } = getResendEnv();
        const visitor = visitorKey(context.clientAddress, RESEND_API_KEY);
        const wait = await waitLeft(db, visitor);

        if (!isOwner(email)) {
          if (wait > 0) {
            throw tooManyTries(wait);
          }

          const next = await countWrongTry(db, visitor);

          throw new ActionError({
            code: "FORBIDDEN",
            message: `That email can't sign in here.${next > 0 ? ` ${tryAgainIn(next)}` : ""}`,
          });
        }

        if (await claimLink(db, visitor)) {
          try {
            await sendSignInLink(db, context);
          } catch (error) {
            await releaseLink(db, visitor);
            throw error;
          }
        }

        // My link still goes out while someone on my network has to wait, but
        // the page says the same to everyone, or waiting would stop no guess.
        if (wait > 0) {
          throw tooManyTries(wait);
        }

        return { ok: true };
      })
    ),
  input: z.object({ email: z.string().trim().max(254) }),
});

/** Tries the spam check for me, so I know it works before the forms open. */
const testCheck = defineAction({
  handler: ({ check }, context) =>
    asOwner(context, async () => ({
      passed: await passedCheck(check, {
        hostname: context.url.hostname,
        visitor: context.clientAddress,
      }),
    })),
  input: z.object({ check: z.string() }),
});

const leave = defineAction({
  accept: "form",
  handler: (_input, context) =>
    guarded("sign-out", async () => {
      const names = await withDatabase((db) => signOut(db, context));
      const secure = context.url.protocol === "https:";

      for (const name of names) {
        context.cookies.delete(name, { path: "/", secure });
      }

      return { ok: true };
    }),
});

const decide = defineAction({
  accept: "form",
  handler: (input, context) =>
    asOwner(context, async (db, owner) => {
      if (input.decision === "offer" && !input.discount) {
        throw new ActionError({
          code: "BAD_REQUEST",
          message: "Add the discount, from 1 to 100.",
        });
      }

      const saved = await decideEntry(db, owner, {
        decision: input.decision,
        discount:
          input.decision === "offer"
            ? (input.discount ?? undefined)
            : undefined,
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
  handler: ({ id, shown }, context) =>
    asOwner(context, async (db, owner) => {
      const entry = await claimResult(db, owner, id);
      const mail = entry && resultMail(entry);

      if (!mail) {
        throw new ActionError({
          code: "CONFLICT",
          message: "There's no email to send for that entry.",
        });
      }

      // The page may be old: only ever send the email that was on it.
      if (mail.text !== shown.replaceAll("\r\n", "\n")) {
        await releaseResult(db, owner, id);

        throw new ActionError({
          code: "CONFLICT",
          message:
            "That entry has changed since you opened it, so nothing was sent. Read the email again, then send it.",
        });
      }

      try {
        await sendMail(entry.email, mail, `giveaway-result/${id}`);
      } catch (error) {
        await releaseResult(db, owner, id);
        throw error;
      }

      return { id };
    }),
  input: z.object({ id: z.uuid(), shown: z.string() }),
});

export const giveawayActions = {
  decide,
  enter,
  leave,
  requestSignIn,
  sendResult,
  testCheck,
};
