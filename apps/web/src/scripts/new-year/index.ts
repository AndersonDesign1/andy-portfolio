/**
 * Welcome to 2027: Midnight on the homepage, and now and then a rocket on
 * every other page. site.ts imports this only in season (lib/festive.ts).
 *
 * The button in the header stops the fireworks, and people whose device asks
 * for reduced motion start with them stopped. Stopped isn't empty: the same
 * lights are there, softer and still.
 */

import { startMidnight } from "./midnight";
import { createSky } from "./sky";
import type { Sky } from "./sky";

const CHOICE_KEY = "andy-fireworks";

/** Seconds between rockets: at least `least`, at most `least + spread`. */
interface Pace {
  first: number;
  least: number;
  power: number;
  spread: number;
  strength: number;
}

/** Someone who presses start shouldn't wait to see it work. */
const RESTART_SECONDS = 0.3;

const HOME: Pace = { first: 5, least: 5, power: 1, spread: 5, strength: 1 };

const PAGE: Pace = {
  first: 4,
  least: 14,
  power: 0.6,
  spread: 12,
  strength: 0.85,
};

/** Pages people read or type on: rare, small and faint. */
const QUIET: Pace = {
  first: 12,
  least: 40,
  power: 0.28,
  spread: 30,
  strength: 0.5,
};

/** The countdown has the sky to itself for this long. */
const SHOW_SECONDS = 12;

const QUIET_PATHS = /^\/(?:blog|case-studies|giveaway)\/.+|^\/contact\/?$/u;

/** Site content is 1120px wide; beyond it there's room for fireworks. */
const CONTENT_WIDTH = 1120;
const ROOMY_MARGIN = 90;

/** The countdown plays once per visit, for whoever has motion on. */
let countedDown = false;

const readChoice = () => {
  try {
    return localStorage.getItem(CHOICE_KEY);
  } catch {
    return null;
  }
};

const saveChoice = (choice: "moving" | "still") => {
  try {
    localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
};

const isTyping = () =>
  document.activeElement?.matches("input, textarea, select") ?? false;

/** In the margins when there are any, so the words stay clear. */
const somewhere = (home: boolean, small: boolean) => {
  const { innerHeight, innerWidth } = window;
  const margin = (innerWidth - CONTENT_WIDTH) / 2;
  const y = innerHeight * (0.1 + Math.random() * 0.2);

  if (home || margin < ROOMY_MARGIN) {
    const x = innerWidth * (0.12 + Math.random() * 0.76);

    // Small ones stay up by the header, over the gap above the title.
    return { x, y: small ? innerHeight * (0.08 + Math.random() * 0.04) : y };
  }

  const inside = margin * (0.25 + Math.random() * 0.5);

  return { x: Math.random() < 0.5 ? inside : innerWidth - inside, y };
};

const takeOff = (home: boolean) => {
  const shelf = home ? document.querySelector(".proj-shot") : null;
  const top = shelf?.getBoundingClientRect().top ?? window.innerHeight;

  return top > 0 ? Math.min(window.innerHeight, top + 20) : window.innerHeight;
};

const keepLaunching = (
  sky: Sky,
  signal: AbortSignal,
  pace: Pace & { home: boolean }
) => {
  let timer = 0;

  const launchIn = (seconds: number) => {
    timer = window.setTimeout(() => {
      const atTop = window.scrollY < window.innerHeight * 0.5;
      const home = pace.home && atTop;

      if (!(document.hidden || isTyping())) {
        const power = pace.home && !atTop ? QUIET.power : pace.power;
        const small = power <= QUIET.power;
        sky.launch({
          at: somewhere(home, small),
          from: takeOff(home),
          power,
        });
      }

      const rest = pace.home && !atTop ? PAGE : pace;
      launchIn(rest.least + Math.random() * rest.spread);
    }, seconds * 1000);
  };

  launchIn(pace.first);
  signal.addEventListener("abort", () => {
    window.clearTimeout(timer);
  });
};

const decorate = async (
  signal: AbortSignal,
  options: { restarted: boolean; still: boolean }
) => {
  const { restarted, still } = options;

  if (location.pathname === "/") {
    const countdown = !(still || countedDown);
    countedDown ||= countdown;
    const sky = await startMidnight(signal, { countdown, still });

    if (sky) {
      const soon = restarted ? RESTART_SECONDS : HOME.first;
      const first = countdown ? SHOW_SECONDS : soon;
      keepLaunching(sky, signal, { ...HOME, first, home: true });
    }

    return;
  }

  const pace = QUIET_PATHS.test(location.pathname) ? QUIET : PAGE;

  if (still) {
    // One burst in the corner, drawn once.
    const width = document.documentElement.clientWidth;
    const power = width < 760 ? 0.14 : 0.4;
    const y = width < 760 ? 104 : 150;
    createSky(signal, { still, strength: pace.strength * 0.6 }).settle([
      { at: { x: width * 0.92, y }, power },
    ]);

    return;
  }

  const sky = createSky(signal, { still, strength: pace.strength });
  const first = restarted ? RESTART_SECONDS : pace.first;
  keepLaunching(sky, signal, { ...pace, first, home: false });
};

export const startNewYear = async (signal: AbortSignal) => {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  const button = document.querySelector<HTMLButtonElement>(
    "[data-fireworks-toggle]"
  );

  let playing = new AbortController();

  signal.addEventListener("abort", () => {
    playing.abort();
  });

  const play = async (restarted: boolean) => {
    playing.abort();
    playing = new AbortController();
    const choice = readChoice();
    const still = choice ? choice === "still" : calm.matches;
    const label = still ? "Start the fireworks" : "Stop the fireworks";
    button?.setAttribute("aria-label", label);
    button?.setAttribute("title", label);
    button?.classList.toggle("off", still);
    await decorate(playing.signal, { restarted, still });
  };

  button?.addEventListener(
    "click",
    () => {
      const wasStill = button.classList.contains("off");
      saveChoice(wasStill ? "moving" : "still");
      void play(wasStill);
    },
    { signal }
  );

  calm.addEventListener(
    "change",
    () => {
      void play(false);
    },
    { signal }
  );

  await play(false);
};
