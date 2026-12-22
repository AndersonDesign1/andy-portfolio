/**
 * Inbound Resend webhook: forwards received mail to CONTACT_EMAIL.
 *
 * WARNING — do NOT set CONTACT_EMAIL to the Resend inbound address
 * (contact@andersonjoseph.com). This handler forwards to CONTACT_EMAIL; if that
 * address is the same inbox Resend receives on, each forward triggers another
 * email.received event and burns through daily send/receive limits in a loop.
 * Use an external inbox instead (e.g. a personal Gmail address).
 *
 * WARNING — do NOT smoke-test sendEmail or this webhook on the live site;
 * use local dev only. A single misconfigured forward can exhaust the free tier.
 */
import type { APIRoute } from "astro";
import { Resend } from "resend";
import { z } from "zod";

export const prerender = false;

const emailEventSchema = z.object({
  data: z
    .object({
      email_id: z.string().optional(),
      from: z.string().optional(),
      subject: z.string().optional(),
      to: z.array(z.string()).optional(),
    })
    .optional(),
  type: z.string().optional(),
});

/** Fetches the mail an event is about and sends it on to `contactEmail`. */
const forward = async (
  resend: Resend,
  data: z.infer<typeof emailEventSchema>["data"],
  contactEmail: string
) => {
  const { from, to, subject, email_id } = data ?? {};

  if (!email_id) {
    return Response.json({ error: "Missing email_id" }, { status: 400 });
  }

  // The SDK returns API errors instead of throwing them. Answering 500 makes
  // Resend deliver this event again later, so the mail isn't lost.
  const { data: received, error: fetchError } =
    await resend.emails.receiving.get(email_id);

  if (fetchError || !received) {
    console.error("[email webhook] couldn't fetch the mail", fetchError);

    return Response.json({ error: "Failed to fetch email" }, { status: 500 });
  }

  const mail = {
    from: "Inbox Forward <contact@andersonjoseph.com>",
    html: `<p><b>From:</b> ${from}<br/><b>To:</b> ${(to || []).join(", ")}</p><hr/>${received.html || received.text || ""}`,
    subject: `Fwd: ${subject || "(no subject)"}`,
    to: [contactEmail],
  };

  // Keyed by the mail, so a repeated event doesn't forward it twice.
  const { error: sendError } = await resend.emails.send(mail, {
    idempotencyKey: `forward/${email_id}`,
  });

  if (sendError) {
    console.error("[email webhook] couldn't forward the mail", sendError);

    return Response.json({ error: "Failed to forward" }, { status: 500 });
  }

  return Response.json({ ok: true });
};

export const GET: APIRoute = () =>
  Response.json({ status: "Email webhook active" });

export const POST: APIRoute = async ({ request }) => {
  const apiKey = process.env.RESEND_API_KEY;
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  const contactEmail = process.env.CONTACT_EMAIL;

  if (!(apiKey && webhookSecret)) {
    return Response.json(
      { error: "Missing RESEND_API_KEY or RESEND_WEBHOOK_SECRET" },
      { status: 500 }
    );
  }

  if (!contactEmail) {
    return Response.json({ error: "Missing CONTACT_EMAIL" }, { status: 500 });
  }

  const payload = await request.text();
  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!(svixId && svixTimestamp && svixSignature)) {
    return Response.json(
      { error: "Missing signature headers" },
      { status: 401 }
    );
  }

  const resend = new Resend(apiKey);

  try {
    resend.webhooks.verify({
      headers: {
        id: svixId,
        signature: svixSignature,
        timestamp: svixTimestamp,
      },
      payload,
      webhookSecret,
    });
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payloadData: z.infer<typeof emailEventSchema>;

  try {
    payloadData = emailEventSchema.parse(JSON.parse(payload));
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  if (payloadData.type !== "email.received") {
    return Response.json({ ignored: true });
  }

  try {
    return await forward(resend, payloadData.data, contactEmail);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "fail" },
      { status: 500 }
    );
  }
};
