/**
 * What each form asks for, and what's wrong with an answer. The page checks
 * as people type and the server checks again, both with these same rules.
 */

/** "free" is the giveaway; "discount" is for projects it isn't meant for. */
export const ROUTES = ["free", "discount"] as const;

export type Route = (typeof ROUTES)[number];

export const MAINTENANCE = [
  { label: "Yes, I'd like you to continue", value: "yes" },
  { label: "No, I'll take it from there", value: "no" },
  { label: "I'm not sure yet", value: "unsure" },
] as const;

export const OFFERS = [
  { label: "Yes, email it to me", value: "yes" },
  { label: "No, thanks", value: "no" },
] as const;

export interface Answers {
  about: string;
  business: string;
  domain: string;
  domainPlan: string;
  email: string;
  gettingDomain: boolean;
  goal: string;
  maintenance: string;
  name: string;
  offers: string;
  presence: string;
}

export type Question = keyof Answers;

export const NO_ANSWERS: Answers = {
  about: "",
  business: "",
  domain: "",
  domainPlan: "",
  email: "",
  gettingDomain: false,
  goal: "",
  maintenance: "",
  name: "",
  offers: "",
  presence: "",
};

/** In the order they're asked. */
export const QUESTIONS_ASKED: readonly Question[] = [
  "name",
  "email",
  "business",
  "presence",
  "about",
  "goal",
  "domainPlan",
  "domain",
  "gettingDomain",
  "maintenance",
  "offers",
];

/** The answers people write at length, with how long they can be. */
export const LENGTHS = {
  about: { max: 2000, min: 40 },
  goal: { max: 2000, min: 20 },
} as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u;

const number = new Intl.NumberFormat("en");

const plural = (count: number) =>
  `${number.format(count)} ${count === 1 ? "character" : "characters"}`;

const short = (value: string, max: number, missing: string) => {
  if (!value.trim()) {
    return missing;
  }

  return value.trim().length > max
    ? `That's too long. Keep it under ${plural(max)}.`
    : undefined;
};

const long = (
  value: string,
  { max, min }: { max: number; min: number },
  missing: string
) => {
  const { length } = value.trim();

  if (length === 0) {
    return missing;
  }

  if (length < min) {
    return `Tell me a bit more. ${plural(min - length)} to go.`;
  }

  return length > max
    ? `That's ${plural(length - max)} too long. Trim it a little.`
    : undefined;
};

const domainProblem = ({ domain, domainPlan }: Answers) => {
  if (domainPlan === "have") {
    return short(domain, 120, "What's your domain?");
  }

  return domain.trim().length > 120
    ? `That's too long. Keep it under ${plural(120)}.`
    : undefined;
};

/** Every problem, by the question it belongs to, in the order they're asked. */
export const problemsIn = (route: Route, answers: Answers) => {
  const free = route === "free";

  const found: [Question, string | undefined][] = [
    ["name", short(answers.name, 100, "I need your name.")],
    [
      "email",
      short(answers.email, 254, "I need an email to reach you on.") ??
        (EMAIL.test(answers.email.trim())
          ? undefined
          : "That doesn't look like an email address."),
    ],
    ["business", short(answers.business, 120, "What's it called?")],
    [
      "presence",
      free || answers.presence.trim()
        ? short(answers.presence, 300, "Tell me where I can find it.")
        : undefined,
    ],
    ["about", long(answers.about, LENGTHS.about, "Tell me what you do.")],
    ["goal", long(answers.goal, LENGTHS.goal, "Tell me what you need.")],
  ];

  if (free) {
    found.push(
      [
        "domainPlan",
        ["buy", "have"].includes(answers.domainPlan)
          ? undefined
          : "Pick one of these.",
      ],
      ["domain", domainProblem(answers)],
      [
        "gettingDomain",
        answers.domainPlan === "buy" && !answers.gettingDomain
          ? "Tick this if you're getting one. You can't enter without a domain."
          : undefined,
      ],
      [
        "maintenance",
        MAINTENANCE.some(({ value }) => value === answers.maintenance)
          ? undefined
          : "Pick one of these.",
      ],
      [
        "offers",
        OFFERS.some(({ value }) => value === answers.offers)
          ? undefined
          : "Pick one of these.",
      ]
    );
  }

  return found.flatMap(([question, message]) =>
    message ? [{ message, question }] : []
  );
};
