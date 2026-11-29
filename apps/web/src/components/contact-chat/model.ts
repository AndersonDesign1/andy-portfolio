import { EMAIL_REGEX } from "@/lib/constants";

/*
 * The contact chat's script: what I ask, in which order, and how each answer
 * is checked. Kept apart from the React parts so the flow reads top to bottom.
 */

export const TOPICS = [
  "New product",
  "Redesign",
  "AI agents",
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

export const FIELDS: readonly Field[] = ["name", "topic", "message", "email"];

export const EMPTY_ANSWERS: Answers = {
  email: "",
  message: "",
  name: "",
  topic: "",
};

export const MIN_MESSAGE = 10;
export const MAX_MESSAGE = 5000;

/** How long my "typing" dots show before a new question appears. */
export const TYPING_MS = 520;

export const isField = (step: Step): step is Field =>
  FIELDS.some((field) => field === step);

/** Steps where the composer is open for the visitor to type. */
export const isAnswering = (step: Step) => isField(step) || step === "followup";

export const isLongAnswer = (step: Step) =>
  step === "message" || step === "followup";

export const firstName = (name: string) => name.trim().split(/\s+/u)[0] ?? "";

export const QUESTIONS: Record<Field, (answers: Answers) => string> = {
  email: () => "Last thing: where should I send my reply?",
  message: ({ topic }) =>
    topic === "Redesign"
      ? "Tell me about the site or app, what isn't working, and any dates I should know."
      : "Tell me what you're building, where it's stuck, and any dates I should know.",
  name: () => "Hey, I'm Anderson. What should I call you?",
  topic: ({ name }) =>
    `Nice to meet you, ${firstName(name)}. What are you working on?`,
};

export const EDIT_LABELS: Record<Field, string> = {
  email: "Change your email",
  message: "Change your message",
  name: "Change your name",
  topic: "Change the topic",
};

export const PLACEHOLDERS: Record<Step, string> = {
  email: "you@company.com",
  followup: "Add a follow-up note…",
  message: "Write or speak your message…",
  name: "Your name",
  review: "",
  sent: "",
  topic: "Or type what it's about…",
};

export const validate = (field: Field, value: string): string | null => {
  const clean = value.trim();

  if (field === "name" && !clean) {
    return "Add your name so I know who I'm replying to.";
  }

  if (field === "topic" && !clean) {
    return "Pick one above or type what it's about.";
  }

  if (field === "email" && !EMAIL_REGEX.test(clean)) {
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
  error,
  listening,
  step,
  transcribing,
  voiceError,
}: {
  error: string | null;
  listening: boolean;
  step: Step;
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

  return isLongAnswer(step) ? "Shift+Enter adds a new line." : null;
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
