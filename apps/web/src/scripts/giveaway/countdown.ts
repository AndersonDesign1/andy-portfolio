import { sparkText } from "./spark-text";
import type { SparkText } from "./spark-text";

const SECOND = 1000;

const two = (value: number) => String(value).padStart(2, "0");

/** Days, hours, minutes and seconds, two digits each: "15123308". */
const digitsLeft = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / SECOND));

  return [
    Math.floor(seconds / 86_400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ].map(two);
};

/** Runs every countdown on the page off one clock, until the page changes. */
const startCountdowns = (signal: AbortSignal) => {
  const clocks = [...document.querySelectorAll<HTMLElement>("[data-closes]")];
  const [first] = clocks;

  if (!first) {
    return;
  }

  const closes = Number(first.dataset.closes);

  const big = new Map<HTMLElement, SparkText>(
    clocks.flatMap((clock) =>
      clock.querySelector("[data-spark]")
        ? [[clock, sparkText(clock, { signal })]]
        : []
    )
  );

  let timer = 0;

  const tick = () => {
    const left = closes - Date.now();
    const parts = digitsLeft(left);

    for (const clock of clocks) {
      const sparks = big.get(clock);

      if (sparks) {
        for (const [i, digit] of [...parts.join("")].entries()) {
          // Seconds slip by; a new minute, hour or day goes off.
          sparks.set(i, digit, i < 6 ? 420 : 0);
        }
      } else {
        const [days = "", hours = "", minutes = "", seconds = ""] = parts;
        clock.textContent = `${Number(days)}d ${hours}h ${minutes}m ${seconds}s`;
      }
    }

    if (left <= 0) {
      document.documentElement.classList.add("give-over");

      return;
    }

    timer = window.setTimeout(tick, (left % SECOND) + 5);
  };

  tick();
  signal.addEventListener("abort", () => window.clearTimeout(timer));
};

let page = new AbortController();

document.addEventListener("astro:page-load", () => {
  page.abort();
  page = new AbortController();
  startCountdowns(page.signal);

  for (const number of document.querySelectorAll<HTMLElement>(
    "[data-spark-night]"
  )) {
    sparkText(number, { night: true, signal: page.signal });
  }
});

document.addEventListener("astro:before-swap", () => page.abort());
