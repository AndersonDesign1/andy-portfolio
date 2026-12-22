import { useRef, useState } from "react";
import { object, optional, string } from "zod/mini";

import { MAX_MESSAGE } from "@/components/contact-chat/model";

/*
 * After a voice note is transcribed, /api/contact-assist turns the spoken
 * words into clear written text (Claude Haiku on the AI Gateway). For a draft
 * in the composer, the tidied text only replaces it if the visitor hasn't
 * typed in the meantime, and their exact words stay one tap away. Any
 * failure leaves the raw transcript.
 */

const assistSchema = object({
  message: optional(string()),
  reply: optional(string()),
});

export interface Assist {
  /** The tidied message, when tidying was asked for, worked and still fits. */
  message: string;
  /** My one-line reply reflecting what they asked for, when it worked. */
  reply: string;
}

/**
 * Asks /api/contact-assist for a reply (and a tidied message when `tidy`).
 * Any failure comes back as empty strings, so callers use their fallbacks.
 */
export const requestAssist = async (body: {
  text: string;
  tidy: boolean;
  topic: string;
}): Promise<Assist> => {
  try {
    const response = await fetch("/api/contact-assist", {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    if (!response.ok) {
      return { message: "", reply: "" };
    }

    const parsed = assistSchema.safeParse(await response.json());

    const message = parsed.success ? (parsed.data.message?.trim() ?? "") : "";

    return {
      message: message.length <= MAX_MESSAGE ? message : "",
      reply: parsed.success ? (parsed.data.reply?.trim() ?? "") : "",
    };
  } catch {
    // Network trouble: callers keep the raw text and a plain reply.
    return { message: "", reply: "" };
  }
};

/** Short notes read fine as spoken; tidying them isn't worth the wait. */
const MIN_WORDS_TO_TIDY = 6;

export const useVoiceTidy = ({
  getDraft,
  setDraft,
}: {
  getDraft: () => string;
  setDraft: (value: string) => void;
}) => {
  const [tidying, setTidying] = useState(false);
  // The raw transcript, kept while its tidied version is in the draft.
  const [spoken, setSpoken] = useState<string | null>(null);
  const latest = useRef(0);

  const tidy = async (text: string) => {
    // Each call is a new dictation, so the last one's raw words no longer apply.
    setSpoken(null);

    if (text.split(/\s+/u).length < MIN_WORDS_TO_TIDY) {
      return;
    }

    latest.current += 1;
    const run = latest.current;
    setTidying(true);

    const { message: tidied } = await requestAssist({
      text,
      tidy: true,
      topic: "",
    });

    if (run !== latest.current) {
      return;
    }

    setTidying(false);

    // Only swap in the tidy version if nothing changed while it ran.
    if (tidied && getDraft() === text) {
      setDraft(tidied);
      setSpoken(text);
    }
  };

  /** Puts the visitor's exact spoken words back in the draft. */
  const restoreSpoken = () => {
    if (spoken !== null) {
      setDraft(spoken);
      setSpoken(null);
    }
  };

  /** Forgets the raw words, e.g. once the visitor edits or moves on. */
  const forget = () => {
    latest.current += 1;
    setTidying(false);
    setSpoken(null);
  };

  return { forget, restoreSpoken, spoken, tidy, tidying };
};
