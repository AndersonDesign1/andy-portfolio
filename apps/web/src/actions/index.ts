import { z } from "astro/zod";
import { ActionError, defineAction } from "astro:actions";
import { checkBotId } from "botid/server";
import { Resend } from "resend";

import { getDatabaseEnv, getResendEnv } from "@/lib/env";
import { CONTACT_EMAIL as PUBLIC_EMAIL } from "@/lib/site";
import { checkRateLimit, visitorId } from "@/lib/tutor-rate-limit";
import type { RateLimitResult } from "@/lib/tutor-rate-limit";
import { getTutorStore } from "@/lib/tutor-store";

const BLOCKED = "We couldn't send your message. Please try again later.";

const escapeHtml = (text: string): string =>
  text.replaceAll(/[&<>"']/gu, (character) => {
    switch (character) {
      case '"': {
        return "&quot;";
      }

      case "&": {
        return "&amp;";
      }

      case "'": {
        return "&#039;";
      }

      case "<": {
        return "&lt;";
      }

      case ">": {
        return "&gt;";
      }

      default: {
        return character;
      }
    }
  });

/**
 * The visitor's first name for the reply's greeting, only when it looks like
 * a name: letters, apostrophes and hyphens, 30 characters at most. Anything
 * else (a link, a sentence) falls back to a plain "Hi", so the site never
 * mails a stranger's words to an address they typed in.
 */
const greetingName = (name: string): string => {
  const first = name.trim().split(/\s+/u)[0] ?? "";

  return /^[\p{L}'-]{1,30}$/u.test(first) ? first : "";
};

/**
 * The note each sender gets back, in my words. It repeats nothing they wrote
 * except a first name that passes greetingName, so the form can't be used to
 * send someone else's text to an address it was given.
 */
const confirmation = (name: string) => {
  const first = greetingName(name);

  const lines = [
    first ? `Hi ${first},` : "Hi,",
    "",
    "Thanks for getting in touch. I've seen your message and I'll get back to you soon.",
    "",
    "If anything changes before then, just reply to this email.",
    "",
    "Anderson",
  ];

  return {
    html: lines
      .map((line) => (line ? `<p>${escapeHtml(line)}</p>` : ""))
      .join(""),
    text: lines.join("\n"),
  };
};

/** Messages one visitor can send: a few a minute, a handful an hour. */
const SEND_LIMITS = [
  { max: 3, name: "minute", seconds: 60 },
  { max: 10, name: "hour", seconds: 3600 },
];

/** Confirmations one address can receive: one an hour, so the form can't be used to spam it. */
const CONFIRM_LIMITS = [{ max: 1, name: "hour", seconds: 3600 }];

/**
 * Counts one request under `key` and says whether it's allowed. Returns undefined when the limit store
 * can't be reached (e.g. a preview without DATABASE_URL), so each caller
 * decides whether to fail open or closed.
 */
const countRequest = async (
  key: string,
  limits: typeof SEND_LIMITS
): Promise<RateLimitResult | undefined> => {
  try {
    const { DATABASE_URL } = getDatabaseEnv();
    const store = getTutorStore(DATABASE_URL);

    return await checkRateLimit(store, visitorId(key, DATABASE_URL), limits);
  } catch (error) {
    console.error("[contact] rate limit unavailable", error);

    return undefined;
  }
};

/** Resend drops a second send with the same key, e.g. a retry after a dropped connection. */
const idempotency = (requestId: string | undefined, kind: string) =>
  requestId ? { idempotencyKey: `contact-${kind}/${requestId}` } : undefined;

const sendConfirmation = async (
  resend: Resend,
  { email, name }: { email: string; name: string },
  requestId: string | undefined
) => {
  // Fails closed: no limit store, no confirmation. My copy already went out.
  const limit = await countRequest(
    `confirm:${email.trim().toLowerCase()}`,
    CONFIRM_LIMITS
  );

  if (!limit?.allowed) {
    return;
  }

  const reply = confirmation(name);

  try {
    const { error } = await resend.emails.send(
      {
        from: `Anderson Joseph <${PUBLIC_EMAIL}>`,
        html: reply.html,
        replyTo: PUBLIC_EMAIL,
        subject: "Got your message",
        text: reply.text,
        to: [email],
      },
      idempotency(requestId, "confirm")
    );

    if (!error) {
      return;
    }

    console.error("[contact] confirmation failed", error);
  } catch (error) {
    console.error("[contact] confirmation failed", error);
  }

  // Nothing arrived, so it doesn't use up this address's one an hour.
  await limit.refund();
};

export const server = {
  sendEmail: defineAction({
    accept: "form",
    handler: async (input, context) => {
      if (input.projectMilestone) {
        throw new ActionError({ code: "BAD_REQUEST", message: BLOCKED });
      }

      const hasBotIdHeader = Boolean(context.request.headers.get("x-is-human"));

      if (hasBotIdHeader) {
        try {
          const verification = await checkBotId({
            advancedOptions: { checkLevel: "basic" },
          });

          if (verification.isBot) {
            throw new ActionError({ code: "FORBIDDEN", message: BLOCKED });
          }
        } catch (error) {
          if (error instanceof ActionError) {
            throw error;
          }
          // BotID unavailable — continue with honeypot only.
        }
      }

      // Fails open: if the limit store is down, only my own inbox is at risk.
      const limit = await countRequest(
        `send:${context.clientAddress}`,
        SEND_LIMITS
      );

      if (limit && !limit.allowed) {
        throw new ActionError({
          code: "TOO_MANY_REQUESTS",
          message: "Too many messages. Please try again in a little while.",
        });
      }

      const { CONTACT_EMAIL, RESEND_API_KEY } = getResendEnv();
      const resend = new Resend(RESEND_API_KEY);
      const to = CONTACT_EMAIL ?? "josanderson25@gmail.com";

      // A header, not HTML: no escaping, but it has to stay on one line.
      const subject =
        input.subject?.replaceAll(/\s+/gu, " ").trim() ||
        "New Contact Form Submission";

      const { error: sendError } = await resend.emails.send(
        {
          from: "Contact Form <contact@andersonjoseph.com>",
          html: `
          <h2>New Contact Form Submission</h2>
          <p><b>Name:</b> ${escapeHtml(input.name)}</p>
          <p><b>Email:</b> ${escapeHtml(input.email)}</p>
          <p><b>Subject:</b> ${escapeHtml(subject)}</p>
          <p><b>Message:</b><br/>${escapeHtml(input.message).replaceAll("\n", "<br/>")}</p>
        `,
          replyTo: input.email,
          subject,
          to: [to],
        },
        idempotency(input.requestId, "owner")
      );

      if (sendError) {
        console.error("[contact] send failed", sendError);
        throw new ActionError({
          code: "INTERNAL_SERVER_ERROR",
          message: BLOCKED,
        });
      }

      // A short note back to the sender, once: follow-ups from the same chat
      // don't get another. If it fails, their message to me has still gone,
      // so the form doesn't report an error for it.
      if (!subject.startsWith("Follow-up:")) {
        await sendConfirmation(resend, input, input.requestId);
      }

      return {
        message: "Message sent! I'll get back to you soon.",
        ok: true as const,
      };
    },
    input: z.object({
      email: z.email(),
      message: z.string().min(1).max(5000),
      name: z.string().min(1).max(100),
      projectMilestone: z.string().optional(),
      /** One per message from the form, so a retried send isn't delivered twice. */
      requestId: z.string().max(64).optional(),
      subject: z.string().max(200).optional(),
    }),
  }),
};
