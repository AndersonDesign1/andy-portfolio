/**
 * Look 2, First light. The page opens on the last night of 2026. The first
 * sun of 2027 comes up from behind the first project's picture, the whole
 * page warms from night to day and the headline casts a real shadow. With
 * the dark theme the sun only just clears the picture; switching to light
 * finishes the sunrise.
 */

import {
  after,
  clamp,
  isDark,
  make,
  mix,
  prefersCalm,
  splitHeadline,
  takeTurns,
} from "./stage";

type Rgb = [number, number, number];

interface Moment {
  at: number;
  bg: Rgb;
  fg: Rgb;
  /** The glow round the sun, and how strong it is. */
  glow: Rgb;
  haze: number;
  soft: Rgb;
  sun: Rgb;
}

const RISE_SECONDS = 8.5;

/** One morning, from the last of the night to full day. */
const DAY: Moment[] = [
  {
    at: 0,
    bg: [6, 7, 13],
    fg: [237, 237, 237],
    glow: [58, 44, 92],
    haze: 0.35,
    soft: [150, 150, 160],
    sun: [255, 120, 60],
  },
  {
    at: 0.2,
    bg: [17, 18, 38],
    fg: [240, 238, 240],
    glow: [196, 74, 60],
    haze: 0.7,
    soft: [172, 168, 182],
    sun: [255, 126, 62],
  },
  {
    at: 0.36,
    bg: [58, 38, 66],
    fg: [255, 246, 240],
    glow: [255, 122, 66],
    haze: 0.92,
    soft: [226, 204, 208],
    sun: [255, 142, 74],
  },
  {
    at: 0.48,
    bg: [128, 74, 88],
    fg: [255, 250, 246],
    glow: [255, 146, 82],
    haze: 0.95,
    soft: [250, 228, 220],
    sun: [255, 166, 92],
  },
  {
    at: 0.56,
    bg: [222, 146, 118],
    fg: [34, 20, 20],
    glow: [255, 184, 112],
    haze: 0.92,
    soft: [70, 42, 38],
    sun: [255, 206, 132],
  },
  {
    at: 0.72,
    bg: [246, 204, 170],
    fg: [26, 20, 18],
    glow: [255, 218, 158],
    haze: 0.85,
    soft: [74, 58, 50],
    sun: [255, 232, 176],
  },
  {
    at: 0.88,
    bg: [246, 229, 211],
    fg: [23, 22, 21],
    glow: [255, 236, 200],
    haze: 0.7,
    soft: [70, 64, 58],
    sun: [255, 244, 212],
  },
  {
    at: 1,
    bg: [243, 236, 227],
    fg: [23, 23, 23],
    glow: [255, 242, 214],
    haze: 0.75,
    soft: [66, 63, 60],
    sun: [255, 250, 232],
  },
];

/** The dark theme stays in the last minute before sunrise. */
const DAWN: Moment[] = [
  {
    at: 0,
    bg: [5, 5, 5],
    fg: [237, 237, 237],
    glow: [44, 32, 66],
    haze: 0.25,
    soft: [163, 163, 163],
    sun: [255, 110, 52],
  },
  {
    at: 1,
    bg: [7, 6, 9],
    fg: [240, 236, 233],
    glow: [214, 78, 42],
    haze: 0.72,
    soft: [172, 165, 162],
    sun: [255, 138, 70],
  },
];

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

const css = ([r, g, b]: Rgb, alpha = 1) =>
  `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${alpha})`;

const momentAt = (moments: Moment[], t: number): Moment => {
  const next = moments.findIndex(({ at }) => at >= t);
  const to = moments[Math.max(0, next)] ?? moments.at(-1);
  const from = moments[Math.max(0, next - 1)] ?? to;

  if (!(from && to)) {
    throw new Error("A sunrise needs at least one moment");
  }

  const span = to.at - from.at;
  const part = span > 0 ? (t - from.at) / span : 1;

  return {
    at: t,
    bg: blend(from.bg, to.bg, part),
    fg: blend(from.fg, to.fg, part),
    glow: blend(from.glow, to.glow, part),
    haze: mix(from.haze, to.haze, part),
    soft: blend(from.soft, to.soft, part),
    sun: blend(from.sun, to.sun, part),
  };
};

const smooth = (t: number) => t * t * (3 - 2 * t);

const TOKENS = [
  "--bg",
  "--background",
  "--fg",
  "--foreground",
  "--fg-2",
  "--mute",
] as const;

export const startFirstLight = async (signal: AbortSignal) => {
  const title = document.querySelector<HTMLElement>(".hero h1");
  const shelf = document.querySelector<HTMLElement>(".proj-shot");
  await document.fonts.ready;

  if (signal.aborted || !(title && shelf)) {
    return;
  }

  const calm = prefersCalm();
  const root = document.documentElement;
  const headline = splitHeadline(title, signal);

  const sky = make("div", "ny-sky");
  const glow = make("div", "ny-glow");
  const sun = make("div", "ny-sun");
  sky.append(glow, sun);
  document.body.append(sky);
  root.classList.add("first-light");

  /** The shadow each line of words throws towards the reader. */
  const cast = (words: HTMLElement) => {
    const shadow = make("span", "ny-shadow");
    shadow.append(...[...words.childNodes].map((node) => node.cloneNode(true)));
    words.append(shadow);
  };

  cast(headline.line);

  const greet = (...parts: string[]) => {
    headline.say(parts);
    cast(headline.greeting);
  };

  let horizon = 0;
  let width = 0;
  let size = 0;

  const measure = () => {
    width = root.clientWidth;
    horizon = shelf.getBoundingClientRect().top + window.scrollY;
    size = clamp(width * 0.2, 120, 250);
    sky.style.height = `${horizon + 420}px`;
    sun.style.width = `${size}px`;
    sun.style.height = `${size}px`;
  };

  const paint = (t: number, dark: boolean) => {
    const now = momentAt(dark ? DAWN : DAY, t);
    const climb = dark ? 0.22 * smooth(t) : smooth(clamp((t - 0.12) / 0.88));
    const low = horizon + size * 0.62;
    const high = dark ? horizon - size * 1.4 : Math.min(150, horizon * 0.22);
    const y = mix(low, high, climb);
    const x = mix(width * 0.68, width * (width < 760 ? 0.86 : 0.82), climb);
    sun.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`;
    sun.style.background = css(now.sun);
    sun.style.boxShadow = `0 0 ${size * 0.5}px ${size * 0.08}px ${css(now.glow, now.haze * 0.75)}`;

    const spread = mix(0.95, 1.25, climb) * Math.max(width, 760);
    const middle = Math.min(y, horizon + 30);

    glow.style.background = [
      `radial-gradient(${spread * 0.42}px ${spread * 0.3}px at ${x}px ${middle}px, ${css(now.glow, now.haze)}, ${css(now.glow, 0)})`,
      `radial-gradient(${spread}px ${spread * 0.52}px at ${x}px ${middle}px, ${css(now.glow, now.haze * 0.62)}, ${css(now.glow, 0)})`,
    ].join(",");

    const values = [now.bg, now.bg, now.fg, now.fg, now.soft, now.soft];

    for (const [i, token] of TOKENS.entries()) {
      root.style.setProperty(token, css(values[i] ?? now.fg));
    }

    root.classList.toggle("ny-night", !dark && t < 0.52);

    // The lower the sun, the longer the shadow.
    const up = clamp((horizon - y) / Math.max(1, horizon - high));
    root.style.setProperty("--ny-long", String(mix(1.3, 0.34, up)));
    root.style.setProperty("--ny-lean", `${mix(58, 34, up)}deg`);

    root.style.setProperty(
      "--ny-shade",
      dark ? "0" : String(clamp((t - 0.3) / 0.25) * mix(0.3, 0.16, up))
    );
  };

  let dark = isDark();
  let started = 0;
  let frame = 0;
  let t = 0;

  const run = (now: number) => {
    started ||= now;
    t = clamp((now - started) / 1000 / RISE_SECONDS);
    paint(t, dark);

    if (t < 1) {
      frame = requestAnimationFrame(run);
    }
  };

  let morning = new AbortController();

  const begin = () => {
    morning.abort();
    morning = new AbortController();
    const turn = morning.signal;
    signal.addEventListener("abort", () => morning.abort(), { once: true });
    cancelAnimationFrame(frame);
    dark = isDark();
    measure();

    if (calm) {
      greet("Good morning,", "2027.");
      paint(1, dark);

      return;
    }

    started = 0;
    greet("Good night,", "2026.");
    paint(0, dark);
    after(350, turn, () => headline.show(true));
    after(1100, turn, () => {
      frame = requestAnimationFrame(run);
    });
    after(1100 + RISE_SECONDS * 430, turn, () => headline.show(false));
    after(1100 + RISE_SECONDS * 430 + 460, turn, () => {
      greet("Good morning,", "2027.");
      headline.show(true);
    });
    after(1100 + RISE_SECONDS * 1000 + 900, turn, () =>
      takeTurns(headline, turn, { greeting: 2900, headline: 6500 })
    );
  };

  begin();

  const watcher = new MutationObserver(() => {
    if (isDark() !== dark) {
      begin();
    }
  });

  watcher.observe(root, { attributeFilter: ["class"] });

  // The header clears for the sky, and fills again once content is under it.
  const cover = () => root.classList.toggle("ny-scrolled", window.scrollY > 24);

  cover();
  window.addEventListener("scroll", cover, { passive: true, signal });

  window.addEventListener(
    "resize",
    () => {
      if (root.clientWidth !== width) {
        measure();
        paint(t || (calm ? 1 : 0), dark);
      }
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    watcher.disconnect();
    cancelAnimationFrame(frame);
    sky.remove();
    root.classList.remove("first-light", "ny-night", "ny-scrolled");

    for (const token of [...TOKENS, "--ny-long", "--ny-lean", "--ny-shade"]) {
      root.style.removeProperty(token);
    }
  });
};
