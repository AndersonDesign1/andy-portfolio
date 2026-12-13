import {
  ArrowUp02Icon,
  Loading03Icon,
  Mic01Icon,
  StopIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";

import {
  EDIT_LABELS,
  FIELDS,
  MAX_MESSAGE,
  MAX_NAME,
  MAX_TOPIC,
  PLACEHOLDERS,
  QUESTIONS,
  TOPICS,
  firstName,
  isField,
  isLongAnswer,
  stepIndex,
  takesVoice,
} from "@/components/contact-chat/model";
import type {
  Answers,
  Field,
  SentNote,
  Step,
} from "@/components/contact-chat/model";
import { cn } from "@/lib/utils";

const PRESS =
  "active:scale-[0.96] transition-[background-color,color,transform,opacity] duration-150 ease-[var(--ease-out)]";

const CHIP = cn(
  "contact-chip rounded-full bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--fg-2)] hover:text-[var(--fg)]",
  PRESS
);

const THEIR_BUBBLE =
  "rounded-2xl rounded-br-[5px] bg-[var(--fg)] px-4 py-3 text-[15.5px] leading-relaxed whitespace-pre-wrap text-[var(--bg)] [overflow-wrap:anywhere]";

export const TypingDots = () => (
  <li
    aria-label="Anderson is typing"
    className="contact-typing self-start rounded-2xl rounded-bl-[5px] bg-[var(--surface)] px-4 py-4"
  >
    <i />
    <i />
    <i />
  </li>
);

export const MyBubble = ({ children }: { children: ReactNode }) => (
  <li className="ai-rise max-w-[86%] self-start rounded-2xl rounded-bl-[5px] bg-[var(--surface)] px-4 py-3 text-[15.5px] leading-relaxed [overflow-wrap:anywhere] text-[var(--fg)]">
    {children}
  </li>
);

const TheirBubble = ({
  active,
  editable,
  field,
  onEdit,
  value,
}: {
  active: boolean;
  editable: boolean;
  field: Field;
  onEdit: (field: Field) => void;
  value: string;
}) => (
  <li className="ai-rise flex max-w-[86%] flex-col items-end self-end">
    <button
      aria-label={`${EDIT_LABELS[field]}: ${value}`}
      aria-pressed={active}
      className={cn(
        "contact-their text-left disabled:cursor-default",
        THEIR_BUBBLE,
        active && "contact-editing"
      )}
      disabled={!editable}
      onClick={() => onEdit(field)}
      type="button"
    >
      {value}
    </button>
  </li>
);

const QuickReplies = ({ onPick }: { onPick: (topic: string) => void }) => (
  <li className="flex flex-wrap justify-end gap-2 self-end">
    {TOPICS.map((topic, index) => (
      <button
        className={CHIP}
        key={topic}
        onClick={() => onPick(topic)}
        style={{ animationDelay: `${index * 40}ms` }}
        type="button"
      >
        {topic}
      </button>
    ))}
  </li>
);

/** Each question I've asked so far, with the visitor's answer under it. */
/**
 * A voice note on its way: bars that move while it's transcribed and read,
 * before it turns into their written message.
 */
const VoiceNoteBubble = () => (
  <li
    aria-label="Your voice note is being sent"
    className={cn(
      "ai-rise flex items-center gap-3 self-end",
      THEIR_BUBBLE,
      "py-4"
    )}
  >
    <span aria-hidden="true" className="contact-wave">
      {VOICE_BARS.map((height, index) => (
        <i
          // The bars are a fixed decoration and never reorder.
          // oxlint-disable-next-line react/no-array-index-key
          key={index}
          style={{
            animationDelay: `${index * 60}ms`,
            height: `${height}px`,
          }}
        />
      ))}
    </span>
    <span className="text-[14px] opacity-75">Voice note</span>
  </li>
);

/** Bar heights for the voice note's little waveform, in px. */
const VOICE_BARS = [6, 12, 18, 10, 16, 22, 14, 8, 16, 11, 6];

export const AskedSoFar = ({
  ack,
  answers,
  editing,
  editable,
  onEdit,
  onPickTopic,
  step,
  typing,
  voicePending,
}: {
  ack: string;
  answers: Answers;
  editing: Field | null;
  editable: boolean;
  onEdit: (field: Field) => void;
  onPickTopic: (topic: string) => void;
  step: Step;
  typing: boolean;
  voicePending: boolean;
}) => {
  const current = stepIndex(step);
  const asking = isField(step);

  return FIELDS.map((field, index) => {
    const isCurrent = asking && index === current;

    // Every answered question stays in view; editing one never hides the rest.
    if (!(answers[field] || isCurrent)) {
      return null;
    }

    // The question being asked waits for my typing dots.
    if (isCurrent && typing) {
      return <TypingDots key={field} />;
    }

    return (
      <li className="contents" key={field}>
        <ol className="contents">
          <MyBubble>{QUESTIONS[field](answers, ack)}</MyBubble>
          {isCurrent && field === "message" && voicePending && (
            <VoiceNoteBubble />
          )}
          {answers[field] && (
            <TheirBubble
              active={editing === field}
              editable={editable && (editing === null || editing === field)}
              field={field}
              onEdit={onEdit}
              value={answers[field]}
            />
          )}
          {isCurrent && field === "topic" && (
            <QuickReplies onPick={onPickTopic} />
          )}
        </ol>
      </li>
    );
  });
};

export const ReviewStep = ({
  disabled,
  onSend,
  pending,
  typing,
}: {
  /** True while an answer is being changed: nothing sends until it's saved. */
  disabled: boolean;
  onSend: () => void;
  pending: boolean;
  typing: boolean;
}) => {
  if (typing) {
    return <TypingDots />;
  }

  return (
    <>
      <MyBubble>
        That&apos;s everything. Send it to my inbox? Tap any of your answers to
        change it first.
      </MyBubble>
      <li className="ai-rise self-end">
        <button
          className={cn(
            "inline-flex items-center gap-2 rounded-full bg-[var(--fg)] px-4 py-3 text-[14.5px] font-medium text-[var(--bg)] disabled:opacity-50",
            PRESS
          )}
          aria-busy={pending}
          disabled={pending || disabled}
          onClick={onSend}
          type="button"
        >
          Send to Anderson
          <HugeiconsIcon
            className={cn(pending && "animate-spin motion-reduce:animate-none")}
            icon={pending ? Loading03Icon : ArrowUp02Icon}
            size={16}
            strokeWidth={1.8}
          />
        </button>
      </li>
    </>
  );
};

export const SentStep = ({
  answers,
  canFollowUp,
  notes,
  onFollowUp,
  typing,
}: {
  answers: Answers;
  canFollowUp: boolean;
  notes: SentNote[];
  onFollowUp: () => void;
  typing: boolean;
}) => (
  <>
    {notes.map((note) => (
      <li
        className={cn("ai-rise max-w-[86%] self-end", THEIR_BUBBLE)}
        key={note.id}
      >
        {note.text}
      </li>
    ))}
    {typing ? (
      <TypingDots />
    ) : (
      <>
        <li className="ai-rise inline-flex items-center gap-2 self-end text-[13px] text-[var(--mute)]">
          <HugeiconsIcon icon={Tick02Icon} size={14} />
          Delivered to my inbox
        </li>
        <MyBubble>
          {`Got it, ${firstName(answers.name)}. I'll reply to ${answers.email}.`}
        </MyBubble>
        {canFollowUp && (
          <li className="ai-rise self-end">
            <button className={CHIP} onClick={onFollowUp} type="button">
              Add a follow-up note
            </button>
          </li>
        )}
      </>
    )}
  </>
);

const VoiceButton = ({
  disabled,
  listening,
  onToggle,
}: {
  disabled: boolean;
  listening: boolean;
  onToggle: () => void;
}) => (
  <button
    aria-label="Voice message"
    aria-pressed={listening}
    className={cn(
      "inline-grid size-11 place-items-center rounded-full",
      PRESS,
      listening
        ? "bg-[var(--fg)] text-[var(--bg)]"
        : "text-[var(--fg-2)] hover:bg-[var(--raised)] hover:text-[var(--fg)]"
    )}
    disabled={disabled}
    onClick={onToggle}
    title={listening ? "Stop recording" : "Dictate your message"}
    type="button"
  >
    <HugeiconsIcon
      icon={listening ? StopIcon : Mic01Icon}
      size={18}
      strokeWidth={1.7}
    />
  </button>
);

const maxLengthFor = (step: Step) => {
  if (isLongAnswer(step)) {
    return MAX_MESSAGE;
  }

  if (step === "name") {
    return MAX_NAME;
  }

  if (step === "topic") {
    return MAX_TOPIC;
  }

  return 254;
};

const autoCompleteFor = (step: Step) =>
  step === "name" || step === "email" ? step : "off";

const labelFor = (step: Step) =>
  step === "followup" ? "Your follow-up note" : `Your ${step}`;

export interface ComposerProps {
  error: boolean;
  hint: string | null;
  /** A small text button after the hint, e.g. to undo the voice tidy. */
  hintAction?: { label: string; onClick: () => void };
  id: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  listening: boolean;
  onChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onToggleVoice: () => void;
  pending: boolean;
  step: Step;
  transcribing: boolean;
  value: string;
  voiceSupported: boolean;
}

const HintLine = ({
  action,
  error,
  hint,
  id,
}: {
  action?: { label: string; onClick: () => void };
  error: boolean;
  hint: string;
  id: string;
}) => {
  const handleAction = action?.onClick;

  return (
    <p
      className={cn(
        "px-1 text-[13.5px]",
        error ? "text-[var(--fg)]" : "text-[var(--mute)]"
      )}
      id={id}
      role={error ? "alert" : undefined}
    >
      {hint}
      {action && (
        <>
          {" "}
          <button
            className="font-medium text-[var(--fg)] underline decoration-from-font underline-offset-2"
            onClick={handleAction}
            type="button"
          >
            {action.label.toLowerCase()}
          </button>
          .
        </>
      )}
    </p>
  );
};

export const Composer = (props: ComposerProps) => {
  const { error, hint, hintAction, id, inputRef, listening, step, value } =
    props;

  const long = isLongAnswer(step);
  const busy = props.pending || props.transcribing;

  const showHintAction =
    hintAction && !error && !listening && !props.transcribing;

  return (
    <div className="grid gap-2">
      <div className="flex items-end gap-2 rounded-2xl bg-[var(--surface)] p-2 pl-4 transition-shadow duration-150 focus-within:ring-[1.5px] focus-within:ring-[var(--fg)]">
        <label className="sr-only" htmlFor={`${id}-composer`}>
          {labelFor(step)}
        </label>
        <textarea
          aria-describedby={hint ? `${id}-hint` : undefined}
          aria-invalid={error || undefined}
          autoCapitalize={step === "email" ? "none" : "sentences"}
          autoComplete={autoCompleteFor(step)}
          className="[field-sizing:content] max-h-40 min-h-[44px] w-full resize-none bg-transparent py-2 text-[16px] leading-relaxed text-[var(--fg)] outline-none placeholder:text-[var(--mute)]"
          enterKeyHint={long ? "enter" : "send"}
          id={`${id}-composer`}
          inputMode={step === "email" ? "email" : "text"}
          maxLength={maxLengthFor(step)}
          onChange={(event) => props.onChange(event.target.value)}
          onKeyDown={props.onKeyDown}
          placeholder={listening ? "Listening…" : PLACEHOLDERS[step]}
          ref={inputRef}
          rows={long ? 2 : 1}
          spellCheck={step !== "email"}
          value={value}
        />
        <div className="flex shrink-0 items-center gap-2">
          {takesVoice(step) && props.voiceSupported && (
            <VoiceButton
              disabled={busy}
              listening={listening}
              onToggle={props.onToggleVoice}
            />
          )}
          <button
            aria-label={step === "followup" ? "Send note" : "Next"}
            className={cn(
              "inline-grid size-11 place-items-center rounded-full bg-[var(--fg)] text-[var(--bg)] disabled:opacity-35",
              PRESS
            )}
            disabled={busy}
            type="submit"
          >
            <HugeiconsIcon icon={ArrowUp02Icon} size={18} strokeWidth={1.8} />
          </button>
        </div>
      </div>
      {hint && (
        <HintLine
          action={showHintAction ? hintAction : undefined}
          error={error}
          hint={hint}
          id={`${id}-hint`}
        />
      )}
    </div>
  );
};
