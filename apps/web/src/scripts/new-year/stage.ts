/**
 * What every 2027 look shares: a headline that takes turns with a greeting,
 * and small helpers. The headline keeps its real text for screen readers.
 */

export const isDark = () => document.documentElement.classList.contains("dark");

export const prefersCalm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const clamp = (value: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, value));

export const mix = (from: number, to: number, t: number) =>
  from + (to - from) * t;

export const pixels = (value: string) => Number(value.replace("px", ""));

export const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);

export const make = (tag: string, className: string) => {
  const element = document.createElement(tag);
  element.className = className;
  element.setAttribute("aria-hidden", "true");

  return element;
};

/** A timer that a page switch (or another look) cancels. */
export const after = (ms: number, signal: AbortSignal, run: () => void) => {
  const timer = window.setTimeout(run, ms);
  signal.addEventListener("abort", () => window.clearTimeout(timer));
};

export interface Headline {
  greeting: HTMLElement;
  line: HTMLElement;
  /** Each word goes on its own line when that lets the greeting be bigger. */
  say: (parts: (HTMLElement | string)[]) => void;
  show: (greeting: boolean) => void;
  title: HTMLElement;
}

export const splitHeadline = (
  title: HTMLElement,
  signal: AbortSignal
): Headline => {
  const original = [...title.childNodes];
  const line = document.createElement("span");
  line.className = "snow-line";
  line.append(...original);

  const greeting = make("span", "snow-greeting");
  title.classList.add("snow-title");
  title.append(line, greeting);

  /** As big as the headline's space allows, on one line or two. */
  const fit = () => {
    const base = pixels(getComputedStyle(title).fontSize);
    const { offsetHeight: height, offsetWidth: width } = title;
    greeting.style.fontSize = `${base}px`;
    greeting.classList.remove("two-lines");

    const oneLine = Math.min(
      width / greeting.offsetWidth,
      height / greeting.offsetHeight
    );

    greeting.classList.add("two-lines");

    const twoLines = Math.min(
      width / greeting.offsetWidth,
      height / greeting.offsetHeight
    );

    greeting.classList.toggle("two-lines", twoLines > oneLine);
    greeting.style.fontSize = `${base * Math.max(oneLine, twoLines) * 0.98}px`;
  };

  let laidAt = window.innerWidth;

  window.addEventListener(
    "resize",
    () => {
      if (window.innerWidth !== laidAt) {
        laidAt = window.innerWidth;
        fit();
      }
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    title.classList.remove("snow-title", "greeted");
    title.replaceChildren(...original);
  });

  return {
    greeting,
    line,
    say: (parts) => {
      greeting.replaceChildren(
        ...parts.flatMap((part) => {
          const word = document.createElement("span");
          word.append(part);

          return [word, " "];
        })
      );
      fit();
    },
    show: (shown) => title.classList.toggle("greeted", shown),
    title,
  };
};

/** The headline and the greeting take turns, for as long as the page is open. */
export const takeTurns = (
  headline: Headline,
  signal: AbortSignal,
  times: { greeting: number; headline: number }
) => {
  const turn = (greeting: boolean) => {
    headline.show(greeting);
    after(greeting ? times.greeting : times.headline, signal, () =>
      turn(!greeting)
    );
  };

  turn(false);
};
