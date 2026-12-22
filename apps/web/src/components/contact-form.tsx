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
  followUpSubject,
  isAnswering,
  isField,
  isLongAnswer,
  maxLengthFor,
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
import {
  requestAssist,
  useVoiceTidy,
} from "@/components/contact-chat/use-voice-tidy";

/*
 * The contact page as a short conversation: I ask one thing at a time, the
 * visitor answers in the composer, and their answers stay in the thread as
 * bubbles they can tap to change. Nothing is sent until they press Send on
 * the last step, which calls the same `actions.sendEmail` (honeypot intact).
 */

const useConversation = () => {
  const [answers, setAnswers] = useState<Answers>(EMPTY_ANSWERS);
  const [step, setStep] = useState<Step>("topic");
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<SentNote[]>([]);
  // My one-line reply to their message, said before I ask their name.
  const [ack, setAck] = useState("");
  const ackRequest = useRef(0);
  const sendKey = useRef<{ content: string; id: string } | null>(null);
  // A voice note is being transcribed and read before it shows as text.
  const [voicePending, setVoicePending] = useState(false);
  // An earlier answer being changed in place; the rest of the chat stays.
  const [editing, setEditing] = useState<Field | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  // Focus moves to the composer only after the visitor has started, so the
  // page doesn't scroll to the chat on load.
  const started = useRef(false);
  // The draft as of the last render, for the voice tidy's "unchanged?" check.
  const draftRef = useRef("");
  const stepRef = useRef<Step>("topic");
  const editingRef = useRef<Field | null>(null);
  // What was in the composer when an edit opened, put back when it closes.
  const asideRef = useRef("");

  useEffect(() => {
    draftRef.current = draft;
    stepRef.current = step;
    editingRef.current = editing;
  }, [draft, step, editing]);

  const voice = useVoiceTidy({
    getDraft: () => draftRef.current,
    setDraft,
  });

  const dictation = useDictation({
    onTranscript: (said) => {
      if (stepRef.current === "message" && !editingRef.current) {
        sendVoiceNote(said);

        return;
      }

      const answering = editingRef.current ?? stepRef.current;
      const typed = draftRef.current.trim();

      const combined = (typed ? `${typed} ${said}` : said).slice(
        0,
        maxLengthFor(answering)
      );

      draftRef.current = combined;
      setDraft(combined);
      setError(null);
      requestAnimationFrame(() => inputRef.current?.focus());

      if (answering !== "topic") {
        voice.tidy(combined);
      }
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
    voice.forget();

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

  /**
   * After their message: my typing dots while my reply is fetched (at least
   * the usual typing time), then my reply and the next question.
   */
  const replyThenAsk = async (updated: Answers, reply: Promise<string>) => {
    const next = nextStep(updated);
    const startedAt = Date.now();
    setStep(next);
    setTyping(true);
    const said = await reply;

    const finish = () => {
      setAck(said);
      setTyping(false);

      if (isAnswering(next)) {
        focusComposer();
      }
    };

    window.setTimeout(
      finish,
      Math.max(0, TYPING_MS - (Date.now() - startedAt))
    );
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
    setError(null);
    dictation.cancel();

    if (field !== "message") {
      goTo(nextStep(updated));

      return;
    }

    replyThenAsk(
      updated,
      requestAssist({
        text: updated.message,
        tidy: false,
        topic: answers.topic,
      }).then((assist) => assist.reply)
    );
  };

  /**
   * A voice note at the message step goes straight into the thread: a moving
   * waveform while it's transcribed and tidied, then their message as text,
   * then my reply and the next question.
   */
  const sendVoiceNote = async (said: string) => {
    const typed = draftRef.current.trim();
    const text = (typed ? `${typed} ${said}` : said).slice(0, MAX_MESSAGE);

    if (validate("message", text)) {
      setDraft(text);
      setError(
        "I only caught a few words. Add a little more, or record again."
      );

      return;
    }

    started.current = true;
    setDraft("");
    setError(null);
    setVoicePending(true);

    const assist = await requestAssist({
      text,
      tidy: true,
      topic: answers.topic,
    });

    setVoicePending(false);
    const updated = { ...answers, message: assist.message || text };
    setAnswers(updated);
    replyThenAsk(updated, Promise.resolve(assist.reply));
  };

  /** Opens an earlier answer in the composer; nothing else in the chat moves. */
  const handleEdit = (field: Field) => {
    started.current = true;
    dictation.cancel();
    voice.forget();

    if (!editing) {
      asideRef.current = draft;
    }

    setEditing(field);
    setDraft(answers[field]);
    setError(null);
    focusComposer();
  };

  /** Closes the edit and puts back what they were writing before it. */
  const handleCancelEdit = () => {
    dictation.cancel();
    setEditing(null);
    setDraft(asideRef.current);
    asideRef.current = "";
    setError(null);
    voice.forget();
  };

  /** Asks for a fresh one-line reply to a changed message; keeps the old one if it fails. */
  const refreshAck = async (message: string) => {
    ackRequest.current += 1;
    const request = ackRequest.current;

    const { reply } = await requestAssist({
      text: message,
      tidy: false,
      topic: answers.topic,
    });

    // A later edit's reply wins, even when this one resolves after it.
    if (reply && request === ackRequest.current) {
      setAck(reply);
    }
  };

  /**
   * Saves a changed answer where it was. A new message also gets a fresh
   * one-line reply from me; everything else in the chat stays as it was.
   */
  const saveEdit = (field: Field, raw: string) => {
    const problem = validate(field, raw);

    if (problem) {
      setError(problem);

      return;
    }

    const value = raw.trim();
    const changed = value !== answers[field];
    setAnswers((current) => ({ ...current, [field]: value }));
    handleCancelEdit();

    if (field === "message" && changed) {
      refreshAck(value);
    }
  };

  const deliver = (message: string, subject: string, isFollowUp: boolean) => {
    const payload = new FormData();
    payload.set("name", answers.name);
    payload.set("email", answers.email);
    payload.set("subject", subject);
    payload.set("message", message);
    payload.set("projectMilestone", honeypotRef.current?.value ?? "");

    // Retrying a send that didn't go through reuses its key, so Resend drops
    // a duplicate. Once a send succeeds the key is cleared.
    const content = JSON.stringify([
      answers.name,
      answers.email,
      subject,
      message,
    ]);

    if (sendKey.current?.content !== content) {
      sendKey.current = { content, id: crypto.randomUUID() };
    }

    payload.set("requestId", sendKey.current.id);

    startTransition(async () => {
      try {
        const result = await actions.sendEmail(payload);

        if (result.error) {
          setError(
            result.error.message || "That didn't send. Please try again."
          );

          return;
        }

        sendKey.current = null;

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
    // While they're still talking, this finishes the recording instead.
    if (pending || dictation.finish()) {
      return;
    }

    if (editing) {
      saveEdit(editing, draft);

      return;
    }

    if (step === "followup") {
      const problem = validate("message", draft);

      if (problem) {
        setError(problem);

        return;
      }

      deliver(draft.trim(), followUpSubject(answers.topic), true);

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
    voice.forget();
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
    voice,
    ack,
    voicePending,
    editing,
    handleCancelEdit,
  };
};

/** How close to the end of the thread still counts as "at the newest bubble". */
const NEAR_END_PX = 80;

const distanceToEnd = (thread: HTMLElement) =>
  thread.scrollHeight - thread.scrollTop - thread.clientHeight;

const glide = () => (prefersReducedMotion() ? "auto" : "smooth");

/**
 * Keeps the newest bubble in view inside the thread, without moving the page,
 * but never pulls the visitor away from what they're doing:
 *
 * - While an earlier answer is being edited, the thread holds that bubble in
 *   view, whatever arrives below it.
 * - If they've scrolled up to read, new bubbles wait until they come back down.
 * - When an edit is saved or cancelled, the thread returns to the newest bubble.
 */
const useStickToBottom = (editing: Field | null) => {
  const ref = useRef<HTMLOListElement>(null);
  const editingRef = useRef(editing);
  // Set only by the visitor's own scrolling, never by ours.
  const readingAbove = useRef(false);

  useEffect(() => {
    editingRef.current = editing;
    const thread = ref.current;

    if (!thread) {
      return;
    }

    if (!editing) {
      readingAbove.current = false;
      thread.scrollTo({ behavior: glide(), top: thread.scrollHeight });

      return;
    }

    const bubble = thread.querySelector<HTMLElement>(".contact-editing");

    if (!bubble) {
      return;
    }

    const box = bubble.getBoundingClientRect();
    const frame = thread.getBoundingClientRect();

    const top =
      thread.scrollTop +
      (box.top - frame.top) -
      (thread.clientHeight - box.height) / 2;

    thread.scrollTo({ behavior: glide(), top: Math.max(0, top) });
  }, [editing]);

  useEffect(() => {
    const thread = ref.current;

    if (!thread) {
      return;
    }

    const options = { passive: true };

    const noteUserScroll = () =>
      requestAnimationFrame(() => {
        readingAbove.current = distanceToEnd(thread) > NEAR_END_PX;
      });

    const noteReturn = () => {
      if (distanceToEnd(thread) <= NEAR_END_PX) {
        readingAbove.current = false;
      }
    };

    // At the top or bottom of the thread, hand the wheel back to the page so
    // scrolling carries on past the chat instead of stopping dead.
    const passToPage = (event: WheelEvent) => {
      const atTop = thread.scrollTop <= 0;
      const atEnd = distanceToEnd(thread) <= 1;

      const leaving =
        (event.deltaY < 0 && atTop) || (event.deltaY > 0 && atEnd);

      thread.toggleAttribute("data-lenis-prevent", !leaving);
    };

    thread.addEventListener("wheel", passToPage, options);
    thread.addEventListener("wheel", noteUserScroll, options);
    thread.addEventListener("touchmove", noteUserScroll, options);
    thread.addEventListener("scroll", noteReturn, options);

    const observer = new MutationObserver(() => {
      if (editingRef.current || readingAbove.current) {
        return;
      }

      thread.scrollTo({ behavior: glide(), top: thread.scrollHeight });
    });

    observer.observe(thread, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      thread.removeEventListener("wheel", passToPage);
      thread.removeEventListener("wheel", noteUserScroll);
      thread.removeEventListener("touchmove", noteUserScroll);
      thread.removeEventListener("scroll", noteReturn);
    };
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

type Conversation = ReturnType<typeof useConversation>;

/** The composer's status line, its optional text button, and whether a voice note is in flight. */
const composerExtras = (chat: Conversation, composerStep: Step) => {
  const { dictation, editing, step, voice } = chat;

  // From the moment a voice note stops recording until it shows as text.
  const voiceBusy =
    chat.voicePending ||
    (step === "message" &&
      !editing &&
      dictation.transcribing &&
      !chat.draft.trim());

  const hint = statusHint({
    editing: editing !== null,
    error: chat.error,
    listening: dictation.listening,
    step: composerStep,
    tidied: voice.spoken !== null,
    tidying: voice.tidying,
    transcribing: dictation.transcribing,
    voiceError: dictation.error,
  });

  let hintAction: { label: string; onClick: () => void } | undefined;

  if (editing) {
    hintAction = { label: "Cancel", onClick: chat.handleCancelEdit };
  } else if (
    voice.spoken !== null &&
    !(chat.error || dictation.error) &&
    !(dictation.listening || dictation.transcribing)
  ) {
    hintAction = { label: "Use my exact words", onClick: voice.restoreSpoken };
  }

  return { hint, hintAction, voiceBusy };
};

const ContactForm = () => {
  const id = useId();
  const chat = useConversation();
  const { dictation, editing, error, pending, step, typing } = chat;
  const threadRef = useStickToBottom(editing);
  const finished = step === "sent" || step === "followup";
  // The composer answers the current question, or an earlier one being edited.
  const composerStep: Step = editing ?? step;

  const { hint, hintAction, voiceBusy } = composerExtras(chat, composerStep);

  const busy = pending || typing || chat.voice.tidying || voiceBusy;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!busy) {
      chat.handleSubmitDraft();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Short answers send on Enter. In the message, Enter adds a line and
    // Ctrl or Cmd + Enter sends.
    const sends = isLongAnswer(composerStep)
      ? event.ctrlKey || event.metaKey
      : !event.shiftKey;

    if (event.key === "Enter" && sends && !event.nativeEvent.isComposing) {
      event.preventDefault();

      if (!busy) {
        chat.handleSubmitDraft();
      }
    }
  };

  return (
    <div className="contact-chat max-w-[720px] overflow-hidden rounded-[22px] bg-[var(--raised)] shadow-[0_24px_60px_-32px_var(--shadow),inset_0_0_0_1px_rgb(128_128_128/0.14)]">
      <ChatHeader />

      <ol
        aria-label="Conversation with Anderson"
        aria-live="polite"
        className="flex max-h-[min(440px,60dvh)] min-h-[220px] flex-col gap-3 overflow-y-auto px-5 py-5"
        // Lenis smooth-scrolls the page; this lets the thread scroll itself.
        // It is lifted at the thread's edges so the page keeps scrolling.
        data-lenis-prevent
        ref={threadRef}
      >
        <AskedSoFar
          ack={chat.ack}
          answers={chat.answers}
          editing={editing}
          editable={!(finished || pending || typing || voiceBusy)}
          onEdit={chat.handleEdit}
          onPickTopic={chat.handlePickTopic}
          step={step}
          typing={typing}
          voicePending={voiceBusy}
        />
        {step === "review" && (
          <ReviewStep
            disabled={editing !== null}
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

        {(isAnswering(step) || editing) && (
          <Composer
            error={Boolean(error || dictation.error)}
            hint={hint}
            hintAction={hintAction}
            id={id}
            inputRef={chat.inputRef}
            listening={dictation.listening}
            onChange={chat.handleDraftChange}
            onKeyDown={handleKeyDown}
            onToggleVoice={() => dictation.toggle()}
            pending={busy}
            step={composerStep}
            transcribing={dictation.transcribing}
            value={chat.draft}
            voiceSupported={dictation.supported}
          />
        )}
        {!(isAnswering(step) || editing) && error && (
          <p className="px-1 text-[13.5px] text-[var(--fg)]" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  );
};

export default ContactForm;
