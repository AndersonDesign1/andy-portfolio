import { z } from "astro/zod";
import { ActionError, defineAction } from "astro:actions";
import { checkBotId } from "botid/server";
import { Resend } from "resend";

import { getResendEnv } from "@/lib/env";
import { CONTACT_EMAIL as PUBLIC_EMAIL } from "@/lib/site";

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

const sendConfirmation = async (
  resend: Resend,
  name: string,
  email: string
) => {
  const reply = confirmation(name);

  try {
    await resend.emails.send({
      from: `Anderson Joseph <${PUBLIC_EMAIL}>`,
      html: reply.html,
      replyTo: PUBLIC_EMAIL,
      subject: "Got your message",
      text: reply.text,
      to: [email],
    });
  } catch {
    // Nothing to tell the visitor; my copy already went out.
  }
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

      const { CONTACT_EMAIL, RESEND_API_KEY } = getResendEnv();
      const resend = new Resend(RESEND_API_KEY);
      const to = CONTACT_EMAIL ?? "josanderson25@gmail.com";
      const subject = input.subject || "New Contact Form Submission";

      await resend.emails.send({
        from: "Contact Form <contact@andersonjoseph.com>",
        html: `
          <h2>New Contact Form Submission</h2>
          <p><b>Name:</b> ${escapeHtml(input.name)}</p>
          <p><b>Email:</b> ${escapeHtml(input.email)}</p>
          <p><b>Subject:</b> ${escapeHtml(subject)}</p>
          <p><b>Message:</b><br/>${escapeHtml(input.message).replaceAll("\n", "<br/>")}</p>
        `,
        replyTo: input.email,
        subject: escapeHtml(subject),
        to: [to],
      });

      // A short note back to the sender, once: follow-ups from the same chat
      // don't get another. If it fails, their message to me has still gone,
      // so the form doesn't report an error for it.
      if (!subject.startsWith("Follow-up:")) {
        await sendConfirmation(resend, input.name, input.email);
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
      subject: z.string().max(200).optional(),
    }),
  }),
};
