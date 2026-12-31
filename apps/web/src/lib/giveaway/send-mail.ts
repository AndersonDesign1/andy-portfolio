import { Resend } from "resend";

import { getResendEnv } from "@/lib/env";
import type { Mail } from "@/lib/giveaway/emails";
import { CONTACT_EMAIL } from "@/lib/site";

/** Where my own copies and sign-in links go. */
export const ownerEmail = () =>
  getResendEnv().CONTACT_EMAIL ?? "josanderson25@gmail.com";

/**
 * Sends one email from me; throws if Resend refuses it. Resend drops a second
 * send with the same key, so a retry never arrives twice.
 */
export const sendMail = async (
  to: string,
  mail: Mail,
  idempotencyKey: string,
  replyTo = CONTACT_EMAIL
) => {
  const resend = new Resend(getResendEnv().RESEND_API_KEY);

  const { error } = await resend.emails.send(
    {
      ...mail,
      from: `Anderson Joseph <${CONTACT_EMAIL}>`,
      replyTo,
      to: [to],
    },
    { idempotencyKey }
  );

  if (error) {
    throw new Error(`Resend: ${error.message}`);
  }
};
