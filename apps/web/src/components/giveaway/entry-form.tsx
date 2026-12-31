"use client";

import { ArrowRight02Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { actions, isInputError } from "astro:actions";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ReactNode, SubmitEvent } from "react";

import {
  Choice,
  Problem,
  Radios,
  TextField,
} from "@/components/giveaway/fields";
import { Turnstile } from "@/components/giveaway/turnstile";
import { CONDITIONS, WORDS } from "@/data/giveaway";
import {
  LENGTHS,
  MAINTENANCE,
  NO_ANSWERS,
  QUESTIONS_ASKED,
  problemsIn,
} from "@/lib/giveaway/form";
import type { Answers, Question, Route } from "@/lib/giveaway/form";
import { CONTACT_EMAIL } from "@/lib/site";
import { cn } from "@/lib/utils";

/*
 * Entering takes two steps. First every condition, each with its own tick, so
 * nobody finds out later what they agreed to. Then the questions. Asking for
 * a discount skips straight to a shorter set of questions. Either way, it only
 * counts once they open the link sent to their email.
 */

type Step = "conditions" | "questions" | "sent";

const PRIMARY =
  "give-send inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--fg)] px-6 text-[15px] font-medium text-[var(--bg)]";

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
  const ready = ticked.size === CONDITIONS.length;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (ready) {
      onAgree();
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
        <p className="text-[16px] text-[var(--fg-2)]" id="give-all">
          Tick all {CONDITIONS.length} to continue. If one isn&apos;t true for
          you, please don&apos;t enter.
        </p>
      </div>
      <div className="grid gap-2">
        {CONDITIONS.map(({ agree }) => (
          <Choice
            checked={ticked.has(agree)}
            key={agree}
            onChange={(checked) => toggle(agree, checked)}
          >
            {agree}
          </Choice>
        ))}
      </div>
      {/* Still reachable by keyboard, so a screen reader can say why it waits. */}
      <button
        aria-describedby={ready ? undefined : "give-all"}
        aria-disabled={!ready}
        className={cn(PRIMARY, "w-max")}
        type="submit"
      >
        Continue
        <HugeiconsIcon
          className="give-send-arrow"
          icon={ArrowRight02Icon}
          size={18}
        />
      </button>
    </form>
  );
};

const ROUTE_WORDS = {
  discount: {
    about: {
      hint: "What it does, who it's for, and how far along you are.",
      label: "What are you building?",
    },
    business: { label: "What's it called?" },
    goal: {
      hint: "A website, an app, a redesign. Tell me what you have in mind.",
      label: "What do you need from me?",
    },
    heading: "Tell me what you're working on.",
    presence: {
      hint: "A link to the website, the app or the page people know you by.",
      label: "Where can I see it?",
    },
    send: "Send it to me",
  },
  free: {
    about: {
      hint: "What you sell, who buys it, and how long you've been at it.",
      label: "What do you do?",
    },
    business: { label: "What's the business called?" },
    goal: {
      hint: "This is where you convince me. Tell me what it would change for you.",
      label: "Why do you need a website?",
    },
    heading: "Now tell me about your business.",
    presence: {
      hint: "The website you have now, Instagram, Google Maps, a WhatsApp catalogue, or just the address.",
      label: "Where can I find the business right now?",
    },
    send: "Send my entry",
  },
} as const;

const FAILED = "That didn't go through. Check your connection and try again.";

const CHECK_FAILED = {
  blocked:
    "The spam check didn't load. Reload the page, or turn off your ad blocker for it.",
  refused:
    "The spam check didn't let you through. Try it again, or email me your answers.",
};

const goTo = (question: Question) =>
  document.querySelector<HTMLElement>(`#${question}`)?.focus();

const PrivacyNote = ({ free }: { free: boolean }) => (
  <p className="max-w-[34em] text-[14px] text-[var(--mute)]">
    I&apos;m only using this {free ? "for the giveaway" : "to reply to you"}. If
    you want it deleted, just{" "}
    <a
      className="underline underline-offset-3"
      href={`mailto:${CONTACT_EMAIL}`}
    >
      email me
    </a>
    .
  </p>
);

const Questions = ({
  onSent,
  route,
}: {
  onSent: (email: string) => void;
  route: Route;
}) => {
  const words = ROUTE_WORDS[route];
  const free = route === "free";
  const [answers, setAnswers] = useState<Answers>(NO_ANSWERS);
  const [offers, setOffers] = useState(false);
  const [visited, setVisited] = useState<ReadonlySet<Question>>(new Set());
  const [tried, setTried] = useState(false);

  /** What the server said about an answer, until that answer changes. */
  const [refused, setRefused] = useState<Partial<Record<Question, string>>>({});
  const [error, setError] = useState("");
  /** The spam check's token, which works once. */
  const check = useRef("");
  const [checkRound, setCheckRound] = useState(0);
  const [pending, startTransition] = useTransition();
  const trap = useRef<HTMLInputElement>(null);
  const problems = problemsIn(route, answers);

  const problemWith = (question: Question) =>
    refused[question] ??
    (tried || visited.has(question)
      ? problems.find((problem) => problem.question === question)?.message
      : undefined);

  const answer = <Q extends Question>(question: Q, value: Answers[Q]) => {
    setAnswers((current) => ({ ...current, [question]: value }));
    setRefused((current) => ({ ...current, [question]: undefined }));
  };

  const field = (question: Exclude<Question, "gettingDomain">) => ({
    id: question,
    onBlur: () => {
      // Tabbing past an empty field isn't a mistake yet.
      if (answers[question].trim()) {
        setVisited((current) => new Set(current).add(question));
      }
    },
    onChange: (value: string) => answer(question, value),
    problem: problemWith(question),
    value: answers[question],
  });

  const send = async () => {
    const payload = new FormData();

    for (const [question, value] of Object.entries(answers)) {
      if (value === true) {
        payload.set(question, "on");
      } else if (value) {
        payload.set(question, value);
      }
    }

    if (offers) {
      payload.set("offers", "on");
    }

    payload.set("agreed", String(free ? CONDITIONS.length : 0));
    payload.set("check", check.current);
    payload.set("projectMilestone", trap.current?.value ?? "");
    payload.set("route", route);
    const result = await actions.giveaway.enter(payload);

    if (!result.error) {
      onSent(result.data.email);

      return;
    }

    // The spam check's token is spent, so get another for the next try.
    check.current = "";
    setCheckRound((round) => round + 1);

    if (!isInputError(result.error)) {
      setError(result.error.message);

      return;
    }

    const { fields } = result.error;

    const wrong = QUESTIONS_ASKED.flatMap((question) => {
      const [message] = fields[question] ?? [];

      return message ? [[question, message] as const] : [];
    });

    setRefused(Object.fromEntries(wrong));
    const [first] = wrong;

    if (first) {
      goTo(first[0]);
    } else {
      setError(FAILED);
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTried(true);
    setError("");
    const [first] = problems;

    if (first) {
      goTo(first.question);

      return;
    }

    if (!check.current) {
      setError("Finish the spam check above, then send it again.");

      return;
    }

    startTransition(async () => {
      try {
        await send();
      } catch {
        check.current = "";
        setCheckRound((round) => round + 1);
        setError(FAILED);
      }
    });
  };

  const count = tried ? problems.length : 0;
  const promise = problemWith("gettingDomain");

  return (
    <form className="grid gap-7" noValidate onSubmit={handleSubmit}>
      <div className="grid gap-2">
        <Heading>{words.heading}</Heading>
        <p className="text-[15px] text-[var(--fg-2)]">
          Fill in everything marked{" "}
          <span className="text-[var(--give-bad)]">*</span>.
        </p>
      </div>
      <div className="grid gap-7 sm:grid-cols-2 sm:gap-4">
        <TextField
          {...field("name")}
          autoComplete="name"
          label="What's your name?"
        />
        <TextField
          {...field("email")}
          autoComplete="email"
          label="An email you actually check"
          type="email"
        />
      </div>
      <TextField
        {...field("business")}
        {...words.business}
        autoComplete="organization"
      />
      <TextField {...field("presence")} {...words.presence} required={free} />
      <TextField {...field("about")} {...words.about} lengths={LENGTHS.about} />
      <TextField {...field("goal")} {...words.goal} lengths={LENGTHS.goal} />

      {free && (
        <>
          <Radios
            hint="That's your address online, like yourshop.com."
            id="domainPlan"
            label="Do you have a domain?"
            onChange={(value) => answer("domainPlan", value)}
            options={[
              { label: "Yes, I have one", value: "have" },
              { label: "Not yet, but I'm getting one", value: "buy" },
            ]}
            problem={problemWith("domainPlan")}
            value={answers.domainPlan}
          >
            {answers.domainPlan === "have" && (
              <div className="pt-3">
                <TextField
                  {...field("domain")}
                  autoCapitalize="none"
                  label="What is it?"
                />
              </div>
            )}
            {answers.domainPlan === "buy" && (
              <div className="grid gap-3 pt-3">
                <p className="text-[15px] text-[var(--fg-2)]">
                  That&apos;s okay, you can buy one. I&apos;ll check that you
                  have it before I start building.
                </p>
                <Choice
                  checked={answers.gettingDomain}
                  describedBy={promise ? "gettingDomain-problem" : undefined}
                  id="gettingDomain"
                  onChange={(checked) => answer("gettingDomain", checked)}
                  wrong={Boolean(promise)}
                >
                  {WORDS.domainPromise}
                </Choice>
                {promise && (
                  <Problem id="gettingDomain-problem">{promise}</Problem>
                )}
                <div className="pt-3">
                  <TextField
                    {...field("domain")}
                    autoCapitalize="none"
                    label="Do you know which one you want?"
                    required={false}
                  />
                </div>
              </div>
            )}
          </Radios>
          <Radios
            hint="The first 3 months are on me. After that it isn't part of the giveaway, so we'd agree on it separately."
            id="maintenance"
            label="Do you want me to keep maintaining it after 3 months?"
            onChange={(value) => answer("maintenance", value)}
            options={MAINTENANCE}
            problem={problemWith("maintenance")}
            value={answers.maintenance}
          />
          <div className="grid gap-2">
            <p className="text-[15px] font-medium text-[var(--fg)]">
              One more, if you want
            </p>
            <Choice checked={offers} onChange={setOffers}>
              {WORDS.offersLabel}
            </Choice>
          </div>
        </>
      )}

      <div
        aria-hidden="true"
        className="absolute left-[-9999px] size-px overflow-hidden"
      >
        <label htmlFor="project-milestone">Project milestone</label>
        <input
          autoComplete="off"
          id="project-milestone"
          ref={trap}
          tabIndex={-1}
        />
      </div>

      <div className="grid justify-items-start gap-4">
        <Turnstile
          key={checkRound}
          onFail={(why) => setError(CHECK_FAILED[why])}
          onToken={(token) => {
            check.current = token;
            setError("");
          }}
        />
        <button
          aria-busy={pending}
          className={PRIMARY}
          disabled={pending}
          type="submit"
        >
          {pending ? "Sending" : words.send}
          <HugeiconsIcon
            className={cn(
              "give-send-arrow",
              pending && "animate-spin motion-reduce:animate-none"
            )}
            icon={pending ? Loading03Icon : ArrowRight02Icon}
            size={18}
          />
        </button>
        <div role="alert">
          {error && <Problem id="give-error">{error}</Problem>}
          {!error && count > 0 && (
            <Problem id="give-error">
              {count === 1
                ? "One answer above still needs a look."
                : `${count} answers above still need a look.`}
            </Problem>
          )}
        </div>
        <PrivacyNote free={free} />
      </div>
    </form>
  );
};

const Sent = ({ email, route }: { email: string; route: Route }) => (
  <div className="grid gap-3">
    <Heading>I&apos;ve got it. Now check your email.</Heading>
    <p className="max-w-[32em] text-[17px] [overflow-wrap:anywhere] text-[var(--fg-2)]">
      I sent a link to <b className="font-medium text-[var(--fg)]">{email}</b>.
      Open it{" "}
      {route === "free"
        ? "before the timer runs out, because that's what makes your entry count."
        : "so I know the email works, and I'll read what you sent."}
    </p>
    <p className="max-w-[32em] text-[15px] text-[var(--mute)]">
      Can&apos;t find it? Check your spam, or wait two minutes and send the form
      again. If you&apos;ve already confirmed with this email, you&apos;re in,
      so I won&apos;t send another link.
    </p>
  </div>
);

export const EntryForm = ({ route = "free" }: { route?: Route }) => {
  const [step, setStep] = useState<Step>(
    route === "free" ? "conditions" : "questions"
  );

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
          route={route}
        />
      )}
      {step === "sent" && <Sent email={email} route={route} />}
    </div>
  );
};
