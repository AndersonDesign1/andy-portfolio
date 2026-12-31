import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/*
 * The giveaway forms' fields. Each one says whether it's required, shows its
 * own problem right under itself, and long answers count as people type.
 */

const FIELD =
  "w-full rounded-[14px] bg-[var(--give-field)] px-4 py-3 text-[16px] leading-normal text-[var(--fg)] placeholder:text-[var(--mute)]";

const WRONG = "shadow-[inset_0_0_0_1.5px_var(--give-bad)]";

const FOCUS =
  "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-[var(--fg)]";

const number = new Intl.NumberFormat("en");

const Required = () => (
  <span aria-hidden="true" className="text-[var(--give-bad)]">
    {" *"}
  </span>
);

const Problem = ({ children, id }: { children: ReactNode; id: string }) => (
  <p
    className="text-[14.5px] leading-snug font-medium text-[var(--give-bad)]"
    id={id}
  >
    {children}
  </p>
);

const describe = (id: string, hint?: string, problem?: string) =>
  [hint && `${id}-hint`, problem && `${id}-problem`]
    .filter(Boolean)
    .join(" ") || undefined;

interface TextFieldProps {
  autoCapitalize?: string;
  autoComplete?: string;
  hint?: string;
  id: string;
  label: string;
  /** Turns the field into a long answer that counts towards these. */
  lengths?: { max: number; min: number };
  onBlur: () => void;
  onChange: (value: string) => void;
  problem?: string;
  required?: boolean;
  type?: "email" | "text";
  value: string;
}

export const TextField = ({
  autoCapitalize,
  autoComplete,
  hint,
  id,
  label,
  lengths,
  onBlur,
  onChange,
  problem,
  required = true,
  type = "text",
  value,
}: TextFieldProps) => {
  const { length } = value.trim();

  const shared = {
    "aria-describedby": describe(id, hint, problem),
    "aria-invalid": problem ? true : undefined,
    "aria-required": required,
    id,
    name: id,
    onBlur,
    value,
  };

  return (
    <div className="grid content-start gap-2">
      <label className="text-[15px] font-medium text-[var(--fg)]" htmlFor={id}>
        {label}
        {required ? (
          <Required />
        ) : (
          <span className="font-normal text-[var(--mute)]"> (optional)</span>
        )}
      </label>
      {hint && (
        <p
          className="text-[14px] leading-snug text-[var(--mute)]"
          id={`${id}-hint`}
        >
          {hint}
        </p>
      )}
      {lengths ? (
        <textarea
          {...shared}
          className={cn(
            FIELD,
            "field-sizing-content max-h-96 min-h-32 resize-none",
            problem && WRONG
          )}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          className={cn(FIELD, problem && WRONG)}
          onChange={(event) => onChange(event.target.value)}
          type={type}
        />
      )}
      {(problem || lengths) && (
        <div className="flex items-start justify-between gap-4">
          <div>
            {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
          </div>
          {lengths && (
            <span
              aria-hidden="true"
              className={cn(
                "shrink-0 text-[14px] text-[var(--mute)] tabular-nums",
                length > lengths.max && "font-medium text-[var(--give-bad)]"
              )}
            >
              {length < lengths.min
                ? `${length} of at least ${lengths.min}`
                : `${number.format(length)} / ${number.format(lengths.max)}`}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

interface ChoiceProps {
  checked: boolean;
  children: ReactNode;
  /** The problem's id, when this choice has one. */
  describedBy?: string;
  id?: string;
  name?: string;
  onChange: (checked: boolean) => void;
  type?: "checkbox" | "radio";
  value?: string;
  wrong?: boolean;
}

export const Choice = ({
  checked,
  children,
  describedBy,
  id,
  name,
  onChange,
  type = "checkbox",
  value,
  wrong = false,
}: ChoiceProps) => (
  <label
    className={cn(
      "give-choice relative flex cursor-pointer items-start gap-4 rounded-[16px] p-4 text-[16px] leading-[1.5] text-[var(--fg)]",
      wrong && WRONG
    )}
  >
    <input
      aria-describedby={describedBy}
      aria-invalid={wrong || undefined}
      checked={checked}
      className="peer sr-only"
      id={id}
      name={name}
      onChange={(event) => onChange(event.target.checked)}
      type={type}
      value={value}
    />
    {type === "radio" ? (
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-[var(--bg)] shadow-[inset_0_0_0_1.5px_var(--give-edge)] transition-shadow duration-150 *:scale-0 *:transition-transform *:duration-150 peer-checked:shadow-[inset_0_0_0_2px_var(--fg)] peer-checked:*:scale-100",
          FOCUS
        )}
      >
        <span className="size-3 rounded-full bg-[var(--fg)]" />
      </span>
    ) : (
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid size-6 shrink-0 place-items-center rounded-[8px] bg-[var(--bg)] text-[var(--bg)] shadow-[inset_0_0_0_1.5px_var(--give-edge)] transition-[background-color,box-shadow] duration-150 peer-checked:bg-[var(--fg)] peer-checked:shadow-none",
          FOCUS
        )}
      >
        <HugeiconsIcon icon={Tick02Icon} size={16} strokeWidth={2.4} />
      </span>
    )}
    <span>{children}</span>
  </label>
);

interface RadiosProps {
  children?: ReactNode;
  hint?: string;
  id: string;
  label: string;
  onChange: (value: string) => void;
  options: readonly { label: string; value: string }[];
  problem?: string;
  value: string;
}

/** One question, a few answers. `children` shows under the one they picked. */
export const Radios = ({
  children,
  hint,
  id,
  label,
  onChange,
  options,
  problem,
  value,
}: RadiosProps) => (
  <fieldset aria-describedby={describe(id, hint, problem)}>
    <legend className="text-[15px] font-medium text-[var(--fg)]">
      {label}
      <Required />
    </legend>
    <div className="mt-2 grid gap-2">
      {hint && (
        <p
          className="text-[14px] leading-snug text-[var(--mute)]"
          id={`${id}-hint`}
        >
          {hint}
        </p>
      )}
      {options.map((option, i) => (
        <Choice
          checked={value === option.value}
          id={i === 0 ? id : undefined}
          key={option.value}
          name={id}
          onChange={() => onChange(option.value)}
          type="radio"
          value={option.value}
          wrong={Boolean(problem)}
        >
          {option.label}
        </Choice>
      ))}
      {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
      {children}
    </div>
  </fieldset>
);

export { Problem };
