"use client";

import {
  ArrowRight02Icon,
  Loading03Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { actions, isInputError } from "astro:actions";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ReactNode, SubmitEvent } from "react";

import { CONDITIONS, DOMAIN_PROMISE, OFFERS_LABEL } from "@/data/giveaway";
import { cn } from "@/lib/utils";

/*
 * Entering takes two steps. First every condition, each with its own tick, so
 * nobody finds out later what they agreed to. Then the questions. An entry
 * only counts once they open the link sent to their email.
 */

type Step = "conditions" | "questions" | "sent";

const FIELD =
  "w-full rounded-[14px] bg-[var(--give-field)] px-4 py-3 text-[16px] leading-normal text-[var(--fg)] placeholder:text-[var(--mute)]";

const PRIMARY =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--fg)] px-6 text-[15px] font-medium text-[var(--bg)] transition-[transform,opacity] duration-150 ease-[var(--ease)] active:scale-[0.97] disabled:opacity-60";

const Tick = () => (
  <span
    aria-hidden="true"
    className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-[8px] bg-[var(--bg)] text-[var(--bg)] shadow-[inset_0_0_0_1.5px_var(--faint)] transition-[background-color,box-shadow] duration-150 peer-checked:bg-[var(--fg)] peer-checked:shadow-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-[var(--fg)]"
  >
    <HugeiconsIcon icon={Tick02Icon} size={16} strokeWidth={2.4} />
  </span>
);

const TickRow = ({
  checked,
  children,
  missing = false,
  name,
  onChange,
  required = false,
}: {
  checked?: boolean;
  children: ReactNode;
  missing?: boolean;
  name?: string;
  onChange?: (checked: boolean) => void;
  required?: boolean;
}) => (
  <label
    className={cn(
      "relative flex cursor-pointer items-start gap-4 rounded-[16px] bg-[var(--give-field)] p-4 text-[16px] leading-[1.5] text-[var(--fg)]",
      missing && "shadow-[inset_0_0_0_1.5px_var(--fg)]"
    )}
  >
    <input
      aria-invalid={missing || undefined}
      checked={checked}
      className="peer sr-only"
      name={name}
      onChange={(event) => onChange?.(event.target.checked)}
      required={required}
      type="checkbox"
    />
    <Tick />
    <span>{children}</span>
  </label>
);

const Question = ({
  children,
  hint,
  id,
  label,
}: {
  children: ReactNode;
  hint?: string;
  id: string;
  label: string;
}) => (
  <div className="grid gap-2">
    <label className="text-[15px] font-medium text-[var(--fg)]" htmlFor={id}>
      {label}
    </label>
    {hint && (
      <p className="text-[14px] text-[var(--mute)]" id={`${id}-hint`}>
        {hint}
      </p>
    )}
    {children}
  </div>
);

const Heading = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLHeadingElement>(null);

  // Each step replaces the last, so move there for screen readers and phones.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <h2
      className="scroll-mt-24 text-[24px] leading-tight outline-none"
      ref={ref}
      tabIndex={-1}
    >
      {children}
    </h2>
  );
};

const Conditions = ({ onAgree }: { onAgree: () => void }) => {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [tried, setTried] = useState(false);
  const missing = CONDITIONS.length - ticked.size;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (missing === 0) {
      onAgree();
    } else {
      setTried(true);
    }
  };

  const toggle = (agree: string, checked: boolean) =>
    setTicked((current) => {
      const next = new Set(current);

      if (checked) {
        next.add(agree);
      } else {
        next.delete(agree);
      }

      return next;
    });

  return (
    <form className="grid gap-6" noValidate onSubmit={handleSubmit}>
      <div className="grid gap-2">
        <h2 className="text-[24px] leading-tight">First, be honest with me.</h2>
        <p className="text-[16px] text-[var(--fg-2)]">
          Tick what&apos;s true for you. You need all {CONDITIONS.length} to go
          on.
        </p>
      </div>
      <div className="grid gap-2">
        {CONDITIONS.map(({ agree }) => (
          <TickRow
            checked={ticked.has(agree)}
            key={agree}
            missing={tried && !ticked.has(agree)}
            onChange={(checked) => toggle(agree, checked)}
          >
            {agree}
          </TickRow>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button className={PRIMARY} type="submit">
          Continue
          <HugeiconsIcon icon={ArrowRight02Icon} size={18} />
        </button>
        <output className="text-[14.5px] text-[var(--fg-2)]">
          {tried && missing > 0
            ? `${missing} left. If one isn't true for you, please don't enter.`
            : ""}
        </output>
      </div>
    </form>
  );
};

const DomainQuestion = () => {
  const [plan, setPlan] = useState<"buy" | "have" | null>(null);

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-[15px] font-medium text-[var(--fg)]">
        Do you have a domain?
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(
          [
            ["have", "Yes, I have one"],
            ["buy", "Not yet"],
          ] as const
        ).map(([value, label]) => (
          <label
            className="relative flex cursor-pointer items-center gap-3 rounded-[14px] bg-[var(--give-field)] px-4 py-3 text-[16px] has-checked:bg-[var(--fg)] has-checked:text-[var(--bg)] has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-[var(--fg)]"
            key={value}
          >
            <input
              className="sr-only"
              name="domainPlan"
              onChange={() => setPlan(value)}
              required
              type="radio"
              value={value}
            />
            {label}
          </label>
        ))}
      </div>
      {plan === "have" && (
        <input
          aria-label="Your domain"
          autoCapitalize="none"
          className={FIELD}
          maxLength={120}
          name="domain"
          placeholder="yourbusiness.com"
          required
          type="text"
        />
      )}
      {plan === "buy" && (
        <div className="grid gap-2">
          <p className="py-2 text-[15px] text-[var(--fg-2)]">
            That&apos;s okay, you can buy one. I&apos;ll check that you have it
            before I start building.
          </p>
          <TickRow name="gettingDomain" required>
            {DOMAIN_PROMISE}
          </TickRow>
          <input
            aria-label="The domain you want, if you know it"
            autoCapitalize="none"
            className={FIELD}
            maxLength={120}
            name="domain"
            placeholder="The one you want, if you know it"
            type="text"
          />
        </div>
      )}
    </fieldset>
  );
};

const Questions = ({ onSent }: { onSent: (email: string) => void }) => {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = new FormData(event.currentTarget);
    payload.set("agreed", String(CONDITIONS.length));
    setError("");

    startTransition(async () => {
      try {
        const result = await actions.giveaway.enter(payload);

        if (result.error) {
          // Astro joins every problem into one message; the first is enough.
          const [problem] = isInputError(result.error)
            ? Object.values(result.error.fields).flat()
            : [result.error.message];

          setError(problem ?? "That didn't go through. Please try again.");

          return;
        }

        onSent(result.data.email);
      } catch {
        setError(
          "That didn't go through. Check your connection and try again."
        );
      }
    });
  };

  return (
    <form className="grid gap-7" onSubmit={handleSubmit}>
      <Heading>Now tell me about your business.</Heading>
      <div className="grid gap-7 sm:grid-cols-2 sm:gap-4">
        <Question id="name" label="What's your name?">
          <input
            autoComplete="name"
            className={FIELD}
            id="name"
            maxLength={100}
            minLength={2}
            name="name"
            required
          />
        </Question>
        <Question id="email" label="An email you actually check">
          <input
            autoComplete="email"
            className={FIELD}
            id="email"
            maxLength={254}
            name="email"
            required
            type="email"
          />
        </Question>
      </div>
      <Question id="business" label="What's the business called?">
        <input
          autoComplete="organization"
          className={FIELD}
          id="business"
          maxLength={120}
          minLength={2}
          name="business"
          required
        />
      </Question>
      <Question
        hint="Instagram, Google Maps, a WhatsApp catalogue, or just the address."
        id="presence"
        label="Where can I find the business right now?"
      >
        <input
          aria-describedby="presence-hint"
          className={FIELD}
          id="presence"
          maxLength={300}
          minLength={3}
          name="presence"
          required
        />
      </Question>
      <Question
        hint="What you sell, who buys it, and how long you've been at it."
        id="about"
        label="What do you do?"
      >
        <textarea
          aria-describedby="about-hint"
          className={cn(FIELD, "min-h-32 resize-y")}
          id="about"
          maxLength={2000}
          minLength={40}
          name="about"
          required
        />
      </Question>
      <Question
        hint="This is where you convince me. Tell me what it would change for you."
        id="goal"
        label="Why do you need a website?"
      >
        <textarea
          aria-describedby="goal-hint"
          className={cn(FIELD, "min-h-32 resize-y")}
          id="goal"
          maxLength={2000}
          minLength={20}
          name="goal"
          required
        />
      </Question>
      <DomainQuestion />
      <div className="grid gap-2">
        <p className="text-[15px] font-medium text-[var(--fg)]">
          One more, if you want
        </p>
        <TickRow name="offers">{OFFERS_LABEL}</TickRow>
      </div>

      <div
        aria-hidden="true"
        className="absolute left-[-9999px] size-px overflow-hidden"
      >
        <label htmlFor="project-milestone">Project milestone</label>
        <input
          autoComplete="off"
          id="project-milestone"
          name="projectMilestone"
          tabIndex={-1}
        />
      </div>

      <div className="grid justify-items-start gap-4">
        <button
          aria-busy={pending}
          className={PRIMARY}
          disabled={pending}
          type="submit"
        >
          {pending ? "Sending" : "Send my entry"}
          <HugeiconsIcon
            className={cn(pending && "animate-spin motion-reduce:animate-none")}
            icon={pending ? Loading03Icon : ArrowRight02Icon}
            size={18}
          />
        </button>
        {error && (
          <p className="text-[15px] font-medium" role="alert">
            {error}
          </p>
        )}
        <p className="max-w-[34em] text-[14px] text-[var(--mute)]">
          I&apos;m only using this for the giveaway. If you want it deleted,
          just email me.
        </p>
      </div>
    </form>
  );
};

const Sent = ({ email }: { email: string }) => (
  <div className="grid gap-3">
    <Heading>Check your email.</Heading>
    <p className="max-w-[32em] text-[17px] [overflow-wrap:anywhere] text-[var(--fg-2)]">
      I sent a link to <b className="font-medium text-[var(--fg)]">{email}</b>.
      Open it before the timer runs out, because that&apos;s what makes your
      entry count.
    </p>
    <p className="max-w-[32em] text-[15px] text-[var(--mute)]">
      Can&apos;t find it? Check your spam, or wait two minutes and send the form
      again.
    </p>
  </div>
);

export const EntryForm = () => {
  const [step, setStep] = useState<Step>("conditions");
  const [email, setEmail] = useState("");

  return (
    <div className="relative max-w-[720px] rounded-[22px] bg-[var(--raised)] p-5 shadow-[0_24px_60px_-32px_var(--shadow)] sm:p-8">
      {step === "conditions" && (
        <Conditions onAgree={() => setStep("questions")} />
      )}
      {step === "questions" && (
        <Questions
          onSent={(address) => {
            setEmail(address);
            setStep("sent");
          }}
        />
      )}
      {step === "sent" && <Sent email={email} />}
    </div>
  );
};
