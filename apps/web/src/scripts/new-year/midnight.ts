/**
 * Midnight: the homepage from the first second of 2027. The headline counts
 * the last seconds of 2026, sparks hold the year and the 6 blows into a 7,
 * then rockets go up from behind the first project's picture. By night each
 * burst lights the real headline and pictures in its own color.
 */

import { splitHeadline } from "./headline";
import type { Headline } from "./headline";
import { clamp, createSky, glowLevel, isDark } from "./sky";
import type { Glow, Point, Sky, Spark } from "./sky";

const GREETING = "Happy New Year.";

/** The countdown. Midnight is SHOW_LEAD_MS after the start (lib/festive.ts). */
const COUNTDOWN = [
  { at: 1700, text: "23:59:58" },
  { at: 2700, text: "23:59:59" },
];

const GREETING_IN_MS = 400;
const YEAR_IN_MS = 900;
const MIDNIGHT_MS = 3700;

/** The sky keeps bursts half a second apart, whatever is sent up when. */
const VOLLEY = [
  { across: 0.24, at: 0 },
  { across: 0.8, at: 520 },
  { across: 0.5, at: 1040 },
  { across: 0.12, at: 2000 },
  { across: 0.66, at: 2520 },
  { across: 0.9, at: 3040 },
];

/** One rocket per click, but not for every tap of a fast finger. */
const CLICK_REST_MS = 500;

const YEAR_HOLDS_MS = 5200;
const HEADLINE_MS = 6500;
const GREETING_MS = 2900;

const wait = (ms: number, signal: AbortSignal, run: () => void) => {
  const timer = window.setTimeout(run, ms);
  signal.addEventListener("abort", () => window.clearTimeout(timer));
};

/* ---------- the year, held by sparks ---------- */

const YEAR_FONT = '"Inter Variable", Inter, sans-serif';

/** Of the font size: where the digits stand, and how tall they are. */
const BASELINE = 0.86;
const DIGIT_HEIGHT = 0.73;
const YEAR_MARGIN = 12;

const measureText = (text: string, size: number) => {
  const context = document.createElement("canvas").getContext("2d");

  if (!context) {
    return 0;
  }

  context.font = `640 ${size}px ${YEAR_FONT}`;

  return context.measureText(text).width;
};

/** Points spread over the ink of some text. */
const inkPoints = (text: string, size: number, origin: Point): Point[] => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(measureText(text, size)) + 4;
  canvas.height = Math.ceil(size);
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    return [];
  }

  context.font = `640 ${size}px ${YEAR_FONT}`;
  context.fillText(text, 0, size * BASELINE);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const gap = size > 180 ? 7 : 5;
  const points: Point[] = [];

  for (let row = 0; row < canvas.height; row += gap) {
    for (let column = 0; column < canvas.width; column += gap) {
      const x = Math.round(column + (Math.random() - 0.5) * gap * 0.7);
      const y = Math.round(row + (Math.random() - 0.5) * gap * 0.7);

      if ((data[(y * canvas.width + x) * 4 + 3] ?? 0) > 120) {
        points.push({ x: origin.x + x, y: origin.y + y });
      }
    }
  }

  return points;
};

interface Parts {
  hero: HTMLElement;
  lede: HTMLElement;
  shelf: HTMLElement;
  title: HTMLElement;
}

/** Beside the introduction on wide screens, above the first picture on phones. */
const yearSpot = ({ hero, lede, shelf, title }: Parts) => {
  const box = hero.getBoundingClientRect();
  const unit = measureText("2027", 100) / 100;

  if (window.innerWidth >= 900) {
    const words = document.createRange();
    words.selectNodeContents(lede);
    const room = box.right - words.getBoundingClientRect().right - 40;

    return {
      size: room / unit,
      x: box.right - room,
      y: title.getBoundingClientRect().bottom + 16,
    };
  }

  // Whatever is free between the last line and the picture.
  const top = hero.lastElementChild?.getBoundingClientRect().bottom ?? box.top;
  const room = shelf.getBoundingClientRect().top - top;
  const tall = (room - YEAR_MARGIN * 2) / DIGIT_HEIGHT;
  const size = Math.max(40, Math.min((window.innerWidth * 0.62) / unit, tall));

  return {
    size,
    x: (box.left + box.right - size * unit) / 2,
    y: top + room / 2 - size * (BASELINE - DIGIT_HEIGHT / 2),
  };
};

const sparkSize = (size: number) =>
  (isDark() ? 7.5 : 8.5) * (size > 180 ? 1.1 : 0.8);

/* ---------- the light on the page ---------- */

const gradients = (
  box: DOMRect,
  glows: readonly Glow[],
  reach: number,
  strength: number
) =>
  glows.map((glow) => {
    const rgb = glow.color.join(" ");
    const alpha = clamp(glowLevel(glow) * strength);
    const at = `${glow.x - box.left}px ${glow.y - box.top}px`;

    return `radial-gradient(circle ${reach}px at ${at}, rgb(${rgb} / ${alpha}), rgb(${rgb} / 0))`;
  });

const lightUp = (headline: Headline, shots: readonly HTMLElement[]) => {
  const panes = shots.slice(0, 3).map((shot) => {
    const pane = document.createElement("div");
    pane.className = "ny-light";
    shot.append(pane);

    return pane;
  });

  return {
    paint: (all: readonly Glow[]) => {
      const glows = isDark()
        ? all.toSorted((a, b) => glowLevel(b) - glowLevel(a)).slice(0, 3)
        : [];

      // Every place is read before anything is painted, so layout runs once.
      const lines = [headline.line, headline.greeting].map((words) => ({
        box: words.getBoundingClientRect(),
        words,
      }));

      const lit = panes.map((pane) => ({
        box: pane.getBoundingClientRect(),
        pane,
      }));

      for (const { box, words } of lines) {
        words.classList.toggle("ny-lit", glows.length > 0);
        words.style.backgroundImage =
          glows.length > 0
            ? [
                ...gradients(box, glows, 620, 1),
                "linear-gradient(var(--ny-ink), var(--ny-ink))",
              ].join(",")
            : "";
      }

      for (const { box, pane } of lit) {
        pane.style.backgroundImage = gradients(box, glows, 760, 0.28).join(",");
      }
    },
    remove: () => {
      for (const pane of panes) {
        pane.remove();
      }
    },
  };
};

/* ---------- the show ---------- */

const takeTurns = (headline: Headline, signal: AbortSignal) => {
  const turn = (greeting: boolean) => {
    headline.show(greeting);
    wait(greeting ? GREETING_MS : HEADLINE_MS, signal, () => {
      turn(!greeting);
    });
  };

  turn(false);
};

/** The same night, held still: the year and two bursts, as a picture. */
const holdStill = (parts: Parts, signal: AbortSignal) => {
  const draw = (drawing: AbortSignal) => {
    const sky = createSky(drawing, { still: true, strength: 0.55 });
    const spot = yearSpot(parts);
    const { scrollY } = window;
    const width = document.documentElement.clientWidth;
    const wide = width >= 900;

    sky.gather(
      inkPoints("2027", spot.size, { x: spot.x, y: spot.y + scrollY }),
      { x: 0, y: 0 },
      sparkSize(spot.size)
    );
    sky.settle(
      wide
        ? [
            { at: { x: width * 0.76, y: 150 }, power: 0.5 },
            { at: { x: width * 0.92, y: 210 }, power: 0.9 },
          ]
        : [{ at: { x: width * 0.8, y: 102 }, power: 0.1 }]
    );
  };

  let drawing = new AbortController();
  let drawnDark = isDark();
  let drawnFor = "";

  /** The song in the hero arrives late and can add a line. */
  const room = () => `${window.innerWidth} ${parts.hero.offsetHeight}`;

  const redraw = () => {
    drawing.abort();
    drawing = new AbortController();
    drawnDark = isDark();
    drawnFor = room();
    draw(drawing.signal);
  };

  redraw();

  const watcher = new MutationObserver(() => {
    if (isDark() !== drawnDark) {
      redraw();
    }
  });

  watcher.observe(document.documentElement, { attributeFilter: ["class"] });

  const sizer = new ResizeObserver(() => {
    if (room() !== drawnFor) {
      redraw();
    }
  });

  sizer.observe(parts.hero);
  signal.addEventListener("abort", () => {
    watcher.disconnect();
    sizer.disconnect();
    drawing.abort();
  });
};

const countDown = (
  parts: Parts,
  sky: Sky,
  headline: Headline,
  signal: AbortSignal
) => {
  const root = document.documentElement;
  let steady: Spark[] = [];
  let last: Spark[] = [];

  /** The digits that stay (202), and the one that changes. */
  const gather = (text: string, before: string, from?: Point) => {
    const spot = yearSpot(parts);
    const x = spot.x + measureText(before, spot.size);

    return sky.gather(
      inkPoints(text, spot.size, { x, y: spot.y }),
      from ?? { x: spot.x + spot.size * 1.1, y: spot.y + spot.size * 0.5 },
      sparkSize(spot.size)
    );
  };

  root.classList.add("ny-show");
  headline.say("23:59:57");

  wait(GREETING_IN_MS, signal, () => {
    headline.show(true);
  });

  wait(YEAR_IN_MS, signal, () => {
    steady = gather("202", "");
    last = gather("6", "202");
  });

  for (const { at, text } of COUNTDOWN) {
    wait(at, signal, () => {
      headline.say(text);
    });
  }

  wait(MIDNIGHT_MS, signal, () => {
    const middle = sky.release(last, 420);
    sky.glow(middle, 1.2);
    last = gather("7", "202", middle);
    headline.say(GREETING);

    for (const { across, at } of VOLLEY) {
      wait(at, signal, () => {
        const { innerHeight, innerWidth } = window;
        const top = parts.shelf.getBoundingClientRect().top + 20;
        sky.launch({
          at: {
            x: innerWidth * across,
            y: innerHeight * (0.1 + Math.random() * 0.2),
          },
          from: Math.min(innerHeight, top),
          power: 1,
        });
      });
    }
  });

  wait(MIDNIGHT_MS + YEAR_HOLDS_MS, signal, () => {
    sky.release([...steady, ...last], 120);
    root.classList.remove("ny-show");
    takeTurns(headline, signal);
  });

  signal.addEventListener("abort", () => {
    root.classList.remove("ny-show");
  });
};

export interface MidnightOptions {
  /** Count down from 2026, or go straight to a sky with the odd rocket. */
  countdown: boolean;
  still: boolean;
}

/** Runs the homepage's part. Returns the sky to send more rockets up in. */
export const startMidnight = async (
  signal: AbortSignal,
  { countdown, still }: MidnightOptions
): Promise<Sky | null> => {
  const hero = document.querySelector<HTMLElement>(".hero");
  const title = document.querySelector<HTMLElement>(".hero h1");
  const lede = document.querySelector<HTMLElement>(".hero .lede");
  const shots = [...document.querySelectorAll<HTMLElement>(".proj-shot")];
  const [shelf] = shots;

  // The year is drawn in Inter, so wait for it.
  await document.fonts.ready;

  if (signal.aborted || !(hero && title && lede && shelf)) {
    return null;
  }

  const parts = { hero, lede, shelf, title };

  if (still) {
    holdStill(parts, signal);

    return null;
  }

  const headline = splitHeadline(title, signal);
  const light = lightUp(headline, shots);
  const sky = createSky(signal, { onGlow: light.paint, still, strength: 1 });
  title.classList.add("ny-title");

  if (countdown) {
    countDown(parts, sky, headline, signal);
  } else {
    headline.say(GREETING);
    takeTurns(headline, signal);
  }

  let clicked = 0;

  // Anyone can send one up.
  hero.addEventListener(
    "click",
    ({ clientX, clientY, target, timeStamp }) => {
      const selecting = document.getSelection()?.isCollapsed === false;
      const rested = timeStamp - clicked >= CLICK_REST_MS;

      if (
        rested &&
        !selecting &&
        target instanceof Element &&
        !target.closest("a, button")
      ) {
        clicked = timeStamp;
        sky.launch({
          at: { x: clientX, y: clientY },
          from: Math.min(
            window.innerHeight,
            shelf.getBoundingClientRect().top + 20
          ),
          power: 0.8,
        });
      }
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    light.remove();
    title.classList.remove("ny-title");
  });

  return sky;
};
