"use client";

import {
  ArrowUp02Icon,
  KeyboardIcon,
  Share08Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { Orb } from "@/components/ai/orb";
import { cn } from "@/lib/utils";

const TICK = 50;
const QUESTION = "Tell me about Graft";
const WORDS = QUESTION.split(" ");

/**
 * Milliseconds into a looping demo. With reduced motion it stays on `still`,
 * the frame that shows the finished step.
 */
const useLoop = (length: number, still: number) => {
  const reduced = useReducedMotion();
  const [time, setTime] = useState(0);

  useEffect(() => {
    if (reduced) {
      return;
    }

    const started = performance.now();

    const timer = window.setInterval(() => {
      setTime((performance.now() - started) % length);
    }, TICK);

    return () => window.clearInterval(timer);
  }, [length, reduced]);

  return reduced ? still : time;
};

const between = (time: number, from: number, to: number) =>
  time >= from && time < to;

/** A fingertip that glides to a control and presses it. */
const Finger = ({
  pressed,
  visible,
  x,
  y,
}: {
  pressed: boolean;
  visible: boolean;
  x: number;
  y: number;
}) => (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute top-1/2 left-1/2 size-6 rounded-full bg-[color-mix(in_oklab,var(--fg)_30%,transparent)] shadow-[0_0_0_1.5px_color-mix(in_oklab,var(--fg)_55%,transparent)] transition-[transform,opacity] duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
    style={{
      opacity: visible ? 1 : 0,
      transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${pressed ? 0.8 : 1})`,
    }}
  />
);

const Frame = ({ children }: { children: ReactNode }) => (
  <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-2xl bg-[var(--surface)] px-5">
    {children}
  </div>
);

/** Step 1: a finger holds the orb, the words appear as they're spoken, then it lets go. */
export const TalkDemo = () => {
  const time = useLoop(5200, 3600);
  const pressed = between(time, 1100, 3500);
  const spoken = pressed || between(time, 3500, 4700) ? WORDS.length : 0;

  const words = Math.min(
    spoken,
    pressed ? Math.max(0, Math.floor((time - 1400) / 380) + 1) : spoken
  );

  return (
    <Frame>
      <div className="flex flex-col items-center gap-3">
        <div className="relative">
          <div
            className="transition-transform duration-300 ease-out"
            style={{ transform: pressed ? "scale(0.93)" : "none" }}
          >
            <Orb className="w-20" state={pressed ? "listening" : "idle"} />
          </div>
          <Finger
            pressed={pressed}
            visible={between(time, 500, 3900)}
            x={between(time, 600, 3700) ? 0 : 56}
            y={between(time, 600, 3700) ? 0 : 44}
          />
        </div>
        <span
          className={cn(
            "flex h-6 items-center rounded-full px-3 text-xs font-medium transition-[background-color,color] duration-200",
            words > 0
              ? "bg-[var(--raised)] text-[var(--fg)]"
              : "bg-[var(--raised)] text-[var(--fg-2)]"
          )}
        >
          {words > 0 ? (
            <>
              {WORDS.slice(0, words).join(" ")}
              {pressed && (
                <i className="ml-0.5 inline-block h-3 w-px animate-pulse bg-current" />
              )}
            </>
          ) : (
            "Hold · talk · let go"
          )}
        </span>
      </div>
    </Frame>
  );
};

/**
 * Step 2: the question sits in the box, a finger taps send, it rises into the
 * chat and the orb comes back. With `typed`, the words are typed in first.
 */
export const SendDemo = ({ typed = false }: { typed?: boolean }) => {
  const lead = typed ? 1100 : 0;
  const time = useLoop(4800 + lead, 2600 + lead);
  const at = time - lead;

  const letters = typed
    ? Math.min(QUESTION.length, Math.floor(time / 55))
    : QUESTION.length;

  const sent = at >= 1600 && at < 4400;
  const pressed = between(at, 1250, 1500);

  return (
    <Frame>
      <div className="flex w-full max-w-[260px] flex-col items-stretch gap-3">
        <div className="flex h-8 justify-end">
          <span
            className="rounded-2xl rounded-br-md bg-[var(--fg)] px-3 py-1.5 text-xs font-medium text-[var(--bg)] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
            style={{
              opacity: sent ? 1 : 0,
              transform: sent ? "none" : "translateY(44px) scale(0.92)",
            }}
          >
            {QUESTION}
          </span>
        </div>
        <div className="relative flex items-center gap-2 rounded-2xl bg-[var(--raised)] p-2 pl-3 text-left shadow-[0_12px_30px_-18px_var(--shadow)]">
          <span
            className="grid size-5 shrink-0 place-items-center transition-[opacity,transform] duration-300"
            style={{
              opacity: at >= 2200 && at < 4400 ? 1 : 0,
              transform: at >= 2200 && at < 4400 ? "none" : "scale(0.6)",
            }}
          >
            <Orb className="w-5" state="idle" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px]">
            {sent || at >= 4400 ? (
              <span className="text-[var(--mute)]">Ask anything…</span>
            ) : (
              <span className="text-[var(--fg)]">
                {QUESTION.slice(0, letters)}
                {typed && letters < QUESTION.length && (
                  <i className="ml-px inline-block h-3 w-px animate-pulse bg-current align-middle" />
                )}
              </span>
            )}
          </span>
          <span className="relative inline-grid size-7 shrink-0 place-items-center">
            <span
              className="inline-grid size-7 place-items-center rounded-full bg-[var(--fg)] text-[var(--bg)] transition-transform duration-150"
              style={{ transform: pressed ? "scale(0.86)" : "none" }}
            >
              <HugeiconsIcon icon={ArrowUp02Icon} size={14} strokeWidth={1.8} />
            </span>
            <Finger
              pressed={pressed}
              visible={between(at, 700, 1900)}
              x={between(at, 800, 1700) ? 0 : 30}
              y={between(at, 800, 1700) ? 0 : 34}
            />
          </span>
        </div>
      </div>
    </Frame>
  );
};

/** Step 3: typing stays a tap away, and a tap on share copies a 24-hour link. */
export const ShareDemo = ({ keyboard = true }: { keyboard?: boolean }) => {
  const time = useLoop(4200, 2000);
  const pressed = between(time, 1100, 1350);
  const copied = between(time, 1350, 3600);

  return (
    <Frame>
      <div className="flex flex-col items-center gap-3">
        <div className="flex items-center gap-5">
          {keyboard && (
            <span className="inline-grid size-12 place-items-center rounded-full bg-[var(--raised)] text-[var(--fg)] shadow-sm">
              <HugeiconsIcon icon={KeyboardIcon} size={20} />
            </span>
          )}
          <span className="relative inline-grid size-12 place-items-center">
            <span
              className="inline-grid size-12 place-items-center rounded-full bg-[var(--raised)] text-[var(--fg)] shadow-sm transition-transform duration-150"
              style={{ transform: pressed ? "scale(0.9)" : "none" }}
            >
              <HugeiconsIcon icon={Share08Icon} size={20} />
            </span>
            <Finger
              pressed={pressed}
              visible={between(time, 500, 1800)}
              x={between(time, 600, 1600) ? 0 : 40}
              y={between(time, 600, 1600) ? 0 : 36}
            />
          </span>
        </div>
        <span
          className="rounded-full bg-[var(--raised)] px-3 py-1 text-xs font-medium text-[var(--fg-2)] transition-[opacity,transform] duration-300"
          style={{
            opacity: copied ? 1 : 0.55,
            transform: copied ? "none" : "translateY(2px)",
          }}
        >
          {copied ? "Link copied · lasts 24 hours" : "Share a 24-hour link"}
        </span>
      </div>
    </Frame>
  );
};
