import { tutorTextResponse } from "@andy-portfolio/ai-tutor";
import type { APIRoute } from "astro";
import { z } from "zod";

import { ANDERSON_FACTS } from "@/lib/ai-knowledge";
import { getTutorEnv } from "@/lib/env";
import { giveawayNow } from "@/lib/giveaway/clock";
import { giveawayFacts } from "@/lib/giveaway/facts";
import { MAX_MESSAGE_CHARS } from "@/lib/message-limit";
import { plain, readCapped } from "@/lib/read-capped";
import { SITE_COURSE } from "@/lib/tutor-course";
import { chatMessageSchema } from "@/lib/tutor-messages";
import { checkRateLimit, visitorId } from "@/lib/tutor-rate-limit";
import { recordingReply } from "@/lib/tutor-share";
import { getTutorStore } from "@/lib/tutor-store";

export const prerender = false;

/** Andy's AI, with everything the site says about Anderson right now. */
const siteCourse = (now: Date) => ({
  ...SITE_COURSE,
  about: [ANDERSON_FACTS, giveawayFacts(now)].filter(Boolean).join("\n\n"),
});

/** The page sends its last 20 messages. */
const MAX_HISTORY_MESSAGES = 20;

/** Comfortably above 20 maximum-length messages; bigger bodies are refused. */
const MAX_BODY_BYTES = 512 * 1024;

/** Text-only chat history from the /ai page, ending with the student's turn. */
const requestSchema = z.strictObject({
  messages: z
    .array(chatMessageSchema)
    .min(1)
    .max(MAX_HISTORY_MESSAGES)
    .refine((messages) => messages.at(-1)?.role === "user", {
      message: "The last message must be the student's",
    }),
});

const UNAVAILABLE_TEXT =
  "Andy's AI couldn't connect just now. Try again in a moment.";

/** The validated body; invalid JSON fails the same way as a wrong shape. */
const parseBody = (text: string) => {
  try {
    return requestSchema.safeParse(JSON.parse(text));
  } catch {
    return requestSchema.safeParse({});
  }
};

/**
 * Holds the response until its first text, and throws if there is none. By
 * then the headers would be gone, and the page couldn't tell a failed answer
 * from a lost connection.
 */
const withFirstText = async (response: Response): Promise<Response> => {
  const reader = response.body?.getReader();
  const first = await reader?.read();

  const body = new ReadableStream<Uint8Array>({
    cancel: (reason) => reader?.cancel(reason),
    async pull(controller) {
      const next = await reader?.read();

      if (next?.value) {
        controller.enqueue(next.value);
      } else {
        controller.close();
      }
    },
    start(controller) {
      if (first?.value) {
        controller.enqueue(first.value);
      }
    },
  });

  return new Response(body, { headers: response.headers });
};

export const POST: APIRoute = async ({ clientAddress, cookies, request }) => {
  // Only the site's own page may call this (blocks other sites spending the caps).
  const origin = request.headers.get("origin");

  if (origin !== new URL(request.url).origin) {
    return plain(403, "Forbidden");
  }

  // Count every request (even malformed ones) before doing any parsing work.
  const env = getTutorEnv();
  const budget = getTutorStore(env.DATABASE_URL);

  let limit: Awaited<ReturnType<typeof checkRateLimit>>;

  try {
    limit = await checkRateLimit(
      budget,
      visitorId(clientAddress, env.DATABASE_URL)
    );
  } catch (error) {
    console.error("[tutor] rate limit unavailable", error);

    return plain(503, UNAVAILABLE_TEXT);
  }

  if (!limit.allowed) {
    return plain(
      429,
      `You're sending messages quickly. Try again in ${limit.retryAfterSeconds} seconds.`,
      { "Retry-After": String(limit.retryAfterSeconds) }
    );
  }

  const body = await readCapped(request, MAX_BODY_BYTES);

  if (body === undefined) {
    return plain(413, "That conversation is too long. Start a new chat.");
  }

  const parsed = parseBody(body);

  if (!parsed.success) {
    return plain(
      400,
      `Messages must be text, up to ${MAX_MESSAGE_CHARS} characters each.`
    );
  }

  try {
    const { messages } = parsed.data;
    /** Set when a model finishes, so only whole answers are recorded. */
    let answered = false;

    // The finished reply is fingerprinted so the visitor can share it later.
    const reply = recordingReply(
      tutorTextResponse(
        {
          budget,
          course: siteCourse(giveawayNow({ cookies })),
          messages,
          signal: request.signal,
        },
        () => {
          answered = true;
        },
        // The page shows its own message, and never sends it back as an answer.
        { failureNote: false }
      ),
      budget,
      messages.at(-1)?.content ?? "",
      () => answered
    );

    return await withFirstText(reply);
  } catch (error) {
    // A visitor who pressed Stop isn't a failure.
    if (!request.signal.aborted) {
      console.error("[tutor] failed before any text", error);
    }

    return plain(503, UNAVAILABLE_TEXT);
  }
};
