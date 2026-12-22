import { email, string } from "zod/mini";

/*
 * The contact chat's script: what I ask, in which order, and how each answer
 * is checked. Kept apart from the React parts so the flow reads top to bottom.
 */

export const TOPICS = [
  "A website",
  "A web app",
  "An online store",
  "A redesign",
  "AI in my product",
  "Something else",
] as const;

export const OTHER_TOPIC = "Something else";

export type Field = "name" | "topic" | "message" | "email";

export type Step = Field | "review" | "sent" | "followup";

export type Answers = Record<Field, string>;

export interface SentNote {
  id: number;
  text: string;
}

/** What they want comes first; who they are and where to reply come after. */
export const FIELDS: readonly Field[] = ["topic", "message", "name", "email"];

export const EMPTY_ANSWERS: Answers = {
  email: "",
  message: "",
  name: "",
  topic: "",
};

export const MIN_MESSAGE = 10;
export const MAX_MESSAGE = 5000;
export const MAX_NAME = 100;
export const MAX_TOPIC = 200;
const MAX_EMAIL = 254;

/** The longest subject the server takes (see actions/index.ts). */
const MAX_SUBJECT = 200;

/** A follow-up's subject; a long topic is cut so it still fits. */
export const followUpSubject = (topic: string) =>
  `Follow-up: ${topic}`.slice(0, MAX_SUBJECT);

/** The same check the server makes, so a refused address is caught here. */
const emailSchema = string().check(email());

/** How long my "typing" dots show before a new question appears. */
export const TYPING_MS = 520;

export const isField = (step: Step): step is Field =>
  FIELDS.some((field) => field === step);

/** Steps where the composer is open for the visitor to type. */
export const isAnswering = (step: Step) => isField(step) || step === "followup";

export const isLongAnswer = (step: Step) =>
  step === "message" || step === "followup";

/** Steps where the mic sits beside the box: what it's about, and the long answers. */
export const takesVoice = (step: Step) =>
  step === "topic" || isLongAnswer(step);

/** The longest answer each step takes, typed or dictated. */
export const maxLengthFor = (step: Step) => {
  if (isLongAnswer(step)) {
    return MAX_MESSAGE;
  }

  if (step === "name") {
    return MAX_NAME;
  }

  return step === "topic" ? MAX_TOPIC : MAX_EMAIL;
};

export const firstName = (name: string) => name.trim().split(/\s+/u)[0] ?? "";

const DATES = "and any dates I should know.";

/** What I ask for in the message, by the topic they picked. */
const MESSAGE_PROMPTS = new Map([
  ["A redesign", `Tell me about the site or app, what isn't working, ${DATES}`],
  ["A web app", `Tell me what the app should do, who'll use it, ${DATES}`],
  ["A website", `Tell me who the site is for, what it needs to do, ${DATES}`],
  [
    "AI in my product",
    `Tell me what you'd like AI to handle, where it fits, ${DATES}`,
  ],
  ["An online store", `Tell me what you sell, how orders work today, ${DATES}`],
]);

/** Said when the AI reply isn't available, so the chat never stalls. */
export const FALLBACK_ACK = "Thanks, that gives me a clear picture.";

/**
 * My question for each step. `ack` is my one-line reply to their message
 * (from /api/contact-assist, or FALLBACK_ACK), said just before I ask
 * their name.
 */
export const QUESTIONS: Record<
  Field,
  (answers: Answers, ack: string) => string
> = {
  email: ({ name }) =>
    `Thanks, ${firstName(name)}. Where should I send my reply?`,
  message: ({ topic }) =>
    MESSAGE_PROMPTS.get(topic) ??
    `Tell me what you're working on, where it's stuck, ${DATES}`,
  name: (_answers, ack) => `${ack || FALLBACK_ACK} What should I call you?`,
  topic: () => "Hey, I'm Anderson. What can I help you with?",
};

export const EDIT_LABELS: Record<Field, string> = {
  email: "Change your email",
  message: "Change your message",
  name: "Change your name",
  topic: "Change the topic",
};

export const PLACEHOLDERS: Record<Step, string> = {
  email: "you@company.com…",
  followup: "Add a follow-up note…",
  message: "Type it, or tap the mic and talk…",
  name: "Ada Okafor…",
  review: "",
  sent: "",
  topic: "Or type it, or tap the mic and say it…",
};

export const validate = (field: Field, value: string): string | null => {
  const clean = value.trim();

  if (field === "name" && !clean) {
    return "Add your name so I know who I'm replying to.";
  }

  if (field === "topic" && !clean) {
    return "Pick one above or type what it's about.";
  }

  if (field === "email" && !emailSchema.safeParse(clean).success) {
    return "That email doesn't look right. Check it and try again.";
  }

  if (field === "message" && clean.length < MIN_MESSAGE) {
    return "Write or dictate at least a sentence or two.";
  }

  return null;
};

/** The first field still empty, or the review step once all are answered. */
export const nextStep = (answers: Answers): Step =>
  FIELDS.find((field) => !answers[field].trim()) ?? "review";

/** Position of `step` in the script; review and later sit past the fields. */
export const stepIndex = (step: Step): number =>
  isField(step) ? FIELDS.indexOf(step) : FIELDS.length;

export const statusHint = ({
  editing,
  error,
  listening,
  step,
  tidied,
  tidying,
  transcribing,
  voiceError,
}: {
  editing: boolean;
  error: string | null;
  listening: boolean;
  step: Step;
  tidied: boolean;
  tidying: boolean;
  transcribing: boolean;
  voiceError?: string;
}): string | null => {
  if (error) {
    return error;
  }

  if (voiceError) {
    return voiceError;
  }

  if (listening) {
    return "Listening… tap stop when you're done.";
  }

  if (transcribing) {
    return "Turning your voice into text…";
  }

  if (tidying) {
    return "Tidying up what you said…";
  }

  if (tidied) {
    return "I tidied up what you said. Edit it, or";
  }

  if (editing) {
    return isLongAnswer(step)
      ? "Change your answer and press Ctrl+Enter or ⌘+Enter to save it, or"
      : "Change your answer and press Enter to save it, or";
  }

  return isLongAnswer(step)
    ? "Enter adds a new line. Ctrl+Enter or ⌘+Enter sends."
    : null;
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
