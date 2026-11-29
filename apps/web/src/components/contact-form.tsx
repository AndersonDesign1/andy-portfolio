"use client";

import { actions } from "astro:actions";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { KeyboardEvent, RefObject, SubmitEvent } from "react";

import { useDictation } from "@/components/ai/use-dictation";
import {
  EMPTY_ANSWERS,
  MAX_MESSAGE,
  OTHER_TOPIC,
  TYPING_MS,
  isAnswering,
  isField,
  nextStep,
  prefersReducedMotion,
  statusHint,
  validate,
} from "@/components/contact-chat/model";
import type {
  Answers,
  Field,
  SentNote,
  Step,
} from "@/components/contact-chat/model";
import {
  AskedSoFar,
  Composer,
  ReviewStep,
  SentStep,
} from "@/components/contact-chat/parts";

/*
 * The contact page as a short conversation: I ask one thing at a time, the
 * visitor answers in the composer, and their answers stay in the thread as
 * bubbles they can tap to change. Nothing is sent until they press Send on
 * the last step, which calls the same `actions.sendEmail` (honeypot intact).
 */

const useConversation = () => {
  const [answers, setAnswers] = useState<Answers>(EMPTY_ANSWERS);
  const [step, setStep] = useState<Step>("name");
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<SentNote[]>([]);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  // Focus moves to the composer only after the visitor has started, so the
  // page doesn't scroll to the chat on load.
  const started = useRef(false);

  const dictation = useDictation({
    onTranscript: (spoken) => {
      setDraft((current) => {
        const typed = current.trim();

        return (typed ? `${typed} ${spoken}` : spoken).slice(0, MAX_MESSAGE);
      });
      setError(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    },
  });

  const focusComposer = () =>
    requestAnimationFrame(() =>
      inputRef.current?.focus({ preventScroll: true })
    );

  /**
   * Moves to `next`, showing my typing dots first unless `instant` (going back
   * to a question already asked), then focuses the composer.
   */
  const goTo = (next: Step, instant = false) => {
    setStep(next);
    setError(null);

    const afterTyping = () => {
      if (started.current && isAnswering(next)) {
        focusComposer();
      }
    };

    if (instant || prefersReducedMotion()) {
      afterTyping();

      return;
    }

    setTyping(true);
    window.setTimeout(() => {
      setTyping(false);
      afterTyping();
    }, TYPING_MS);
  };

  const answer = (field: Field, raw: string) => {
    const problem = validate(field, raw);

    if (problem) {
      setError(problem);

      return;
    }

    started.current = true;
    const updated = { ...answers, [field]: raw.trim() };
    setAnswers(updated);
    setDraft("");
    dictation.cancel();
    goTo(nextStep(updated));
  };

  const handleEdit = (field: Field) => {
    started.current = true;
    dictation.cancel();
    setDraft(answers[field]);
    setAnswers((current) => ({ ...current, [field]: "" }));
    goTo(field, true);
  };

  const deliver = (message: string, subject: string, isFollowUp: boolean) => {
    const payload = new FormData();
    payload.set("name", answers.name);
    payload.set("email", answers.email);
    payload.set("subject", subject);
    payload.set("message", message);
    payload.set("projectMilestone", honeypotRef.current?.value ?? "");

    startTransition(async () => {
      try {
        const result = await actions.sendEmail(payload);

        if (result.error) {
          setError(
            result.error.message || "That didn't send. Please try again."
          );

          return;
        }

        if (isFollowUp) {
          setNotes((current) => [
            ...current,
            { id: Date.now(), text: message },
          ]);
        }

        setDraft("");
        goTo("sent");
      } catch {
        setError("That didn't send. Try again, or copy my email above.");
      }
    });
  };

  const handleSubmitDraft = () => {
    if (pending) {
      return;
    }

    if (step === "followup") {
      const problem = validate("message", draft);

      if (problem) {
        setError(problem);

        return;
      }

      deliver(draft.trim(), `Follow-up: ${answers.topic}`, true);

      return;
    }

    if (isField(step)) {
      answer(step, draft);
    }
  };

  const handlePickTopic = (topic: string) => {
    if (topic === OTHER_TOPIC) {
      started.current = true;
      setDraft("");
      inputRef.current?.focus();

      return;
    }

    answer("topic", topic);
  };

  const handleFollowUp = () => {
    started.current = true;
    setStep("followup");
    focusComposer();
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    setError(null);
  };

  return {
    answers,
    dictation,
    draft,
    handleEdit,
    error,
    handleFollowUp,
    honeypotRef,
    inputRef,
    notes,
    pending,
    handlePickTopic,
    handleSend: () => deliver(answers.message, answers.topic, false),
    step,
    handleSubmitDraft,
    typing,
    handleDraftChange,
  };
};

/** Keeps the newest bubble in view inside the thread, without moving the page. */
const useStickToBottom = () => {
  const ref = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const thread = ref.current;

    if (!thread) {
      return;
    }

    const observer = new MutationObserver(() => {
      thread.scrollTo({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        top: thread.scrollHeight,
      });
    });

    observer.observe(thread, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, []);

  return ref;
};

const Honeypot = ({
  id,
  inputRef,
}: {
  id: string;
  inputRef: RefObject<HTMLInputElement | null>;
}) => (
  <div
    aria-hidden="true"
    style={{
      height: 1,
      left: -9999,
      overflow: "hidden",
      position: "absolute",
      width: 1,
    }}
  >
    <label htmlFor={`${id}-milestone`}>Project milestone</label>
    <input
      autoComplete="off"
      defaultValue=""
      id={`${id}-milestone`}
      name="projectMilestone"
      ref={inputRef}
      tabIndex={-1}
      type="text"
    />
  </div>
);

const ChatHeader = () => (
  <div className="flex items-center gap-3 px-5 py-4">
    <span
      aria-hidden="true"
      className="inline-grid size-9 shrink-0 place-items-center rounded-full bg-[var(--surface)] text-xs font-semibold text-[var(--fg)]"
    >
      AJ
    </span>
    <div className="min-w-0">
      <p className="text-[15px] font-medium text-[var(--fg)]">
        Anderson Joseph
      </p>
      <p className="text-[13px] text-[var(--mute)]">
        Replies by email, from me
      </p>
    </div>
  </div>
);

const ContactForm = () => {
  const id = useId();
  const chat = useConversation();
  const threadRef = useStickToBottom();
  const { dictation, error, pending, step, typing } = chat;
  const finished = step === "sent" || step === "followup";

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    chat.handleSubmitDraft();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      chat.handleSubmitDraft();
    }
  };

  const hint = statusHint({
    error,
    listening: dictation.listening,
    step,
    transcribing: dictation.transcribing,
    voiceError: dictation.error,
  });

  return (
    <div className="contact-chat max-w-[720px] overflow-hidden rounded-[22px] bg-[var(--raised)] shadow-[0_24px_60px_-32px_var(--shadow),inset_0_0_0_1px_rgb(128_128_128/0.14)]">
      <ChatHeader />

      <ol
        aria-label="Conversation with Anderson"
        aria-live="polite"
        className="flex max-h-[min(440px,60dvh)] min-h-[220px] flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-5"
        ref={threadRef}
      >
        <AskedSoFar
          answers={chat.answers}
          editable={!(finished || pending)}
          onEdit={chat.handleEdit}
          onPickTopic={chat.handlePickTopic}
          step={step}
          typing={typing}
        />
        {step === "review" && (
          <ReviewStep
            onSend={chat.handleSend}
            pending={pending}
            typing={typing}
          />
        )}
        {finished && (
          <SentStep
            answers={chat.answers}
            canFollowUp={step === "sent"}
            notes={chat.notes}
            onFollowUp={chat.handleFollowUp}
            typing={typing}
          />
        )}
      </ol>

      <form className="grid gap-3 px-5 pb-5" noValidate onSubmit={handleSubmit}>
        <Honeypot id={id} inputRef={chat.honeypotRef} />

        {isAnswering(step) && (
          <Composer
            error={Boolean(error || dictation.error)}
            hint={hint}
            id={id}
            inputRef={chat.inputRef}
            listening={dictation.listening}
            onChange={chat.handleDraftChange}
            onKeyDown={handleKeyDown}
            onToggleVoice={() => dictation.toggle()}
            pending={pending}
            step={step}
            transcribing={dictation.transcribing}
            value={chat.draft}
            voiceSupported={dictation.supported}
          />
        )}
        {!isAnswering(step) && error && (
          <p className="px-1 text-[13.5px] text-[var(--fg)]" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  );
};

export default ContactForm;
