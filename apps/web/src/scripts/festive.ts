/**
 * First Snow: the homepage in December. Snow falls and settles on the real
 * page (the headline's letters, the button, the project pictures),
 * and string lights hang under the header, unlit by day. The headline takes
 * turns with "Merry Christmas.", and switching to dark turns the lights on.
 *
 * site.ts imports this only in season (see lib/festive.ts), so it costs
 * nothing the rest of the year. The styles are "first snow" in site.css.
 * With reduced motion the snow has already settled and nothing falls,
 * and the greeting shows once, when the lights come on.
 */

const SVG = "http://www.w3.org/2000/svg";
const GREETING = "Merry Christmas.";
const LIGHTS_ON_MS = 1300;

/**
 * The headline and the greeting take turns: three seconds of one, two of the
 * other. Each turn adds the time its fade takes to finish.
 */
const FIRST_GREETING_MS = 3000;
const HEADLINE_MS = 3000 + 700;
const GREETING_MS = 2000 + 940;
const RESIZE_MS = 180;

/** Snow starts to lie after a moment, then builds to its full depth. */
const SETTLE_DELAY = 0.8;
const SETTLE_SECONDS = 7;

/** The first flake falls alone; the rest join over this long. */
const GATHER_SECONDS = 5;

/** Sample surfaces every half pixel. */
const STEP = 0.5;

/** Anything steeper than this sheds its snow. */
const STEEPEST = 1.7;
const SOLID_ALPHA = 110;

interface Point {
  x: number;
  y: number;
}

/** An unbroken stretch that snow can lie on, left to right. */
type Ledge = Point[];

interface Drift {
  /** How far the snow hangs down over the edge, in pixels. */
  bite: number;
  canvas: HTMLCanvasElement;
  /** The deepest the snow gets, in pixels. */
  depth: number;
  host: HTMLElement;
  ledges: Ledge[];
  seed: number;
}

const isDark = () => document.documentElement.classList.contains("dark");
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (value: number) => 1 - (1 - clamp(value)) ** 2.2;

/** "16px" as 16. */
const pixels = (value: string) => Number(value.replace("px", ""));

const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);

/** Slow, uneven rolling between 0 and 1, so no drift is a flat strip. */
const rolling = (x: number, seed: number) =>
  0.5 +
  0.24 * Math.sin(x * 0.021 + seed) +
  0.16 * Math.sin(x * 0.057 + seed * 2.3) +
  0.1 * Math.sin(x * 0.13 + seed * 4.1);

const makeCanvas = (className: string) => {
  const canvas = document.createElement("canvas");
  canvas.className = className;
  canvas.setAttribute("aria-hidden", "true");

  return canvas;
};

/* ---------- where snow can lie ---------- */

const toLedges = (points: Point[], narrowest: number): Ledge[] => {
  const ledges: Ledge[] = [];
  let current: Ledge = [];

  for (const point of points) {
    const last = current.at(-1);

    const joins =
      last !== undefined &&
      point.x - last.x <= STEP * 1.5 &&
      Math.abs(point.y - last.y) <= STEP * STEEPEST;

    if (!joins) {
      current = [];
      ledges.push(current);
    }

    current.push(point);
  }

  return ledges.filter((ledge) => ledge.length * STEP >= narrowest);
};

/** The top edge of a box with rounded corners. */
const boxLedges = (box: DOMRect, origin: DOMRect, radius: number) => {
  const points: Point[] = [];
  const r = Math.min(radius, box.height / 2, box.width / 2);

  for (let x = 0; x <= box.width; x += STEP) {
    const fromSide = Math.min(x, box.width - x);
    const inset = Math.max(0, r - fromSide);
    const drop = r - Math.sqrt(Math.max(0, r * r - inset * inset));

    points.push({
      x: box.left - origin.left + x,
      y: box.top - origin.top + drop,
    });
  }

  return toLedges(points, 8);
};

interface Letter {
  char: string;
  rect: DOMRect;
}

/** Every letter with where it really sits, grouped by line. */
const lettersByLine = (host: HTMLElement) => {
  const lines = new Map<number, Letter[]>();
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const range = document.createRange();

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.textContent ?? "";

    for (let i = 0; i < text.length; i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rect = range.getBoundingClientRect();
      const char = text.charAt(i);

      if (rect.width > 0 && char.trim()) {
        const top = Math.round(rect.top);
        const line = lines.get(top) ?? [];
        line.push({ char, rect });
        lines.set(top, line);
      }
    }
  }

  return [...lines.values()];
};

/**
 * The top of the ink in every column of a line of text: the line is drawn
 * off screen, letter by letter, and read back from the top down.
 */
const lineLedges = (letters: Letter[], host: HTMLElement, origin: DOMRect) => {
  const [first] = letters;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!(first && context)) {
    return [];
  }

  const scale = 1 / STEP;
  const width = Math.ceil(origin.width * scale) + 8;
  const height = Math.ceil(first.rect.height * scale);
  const style = getComputedStyle(host);
  canvas.width = width;
  canvas.height = height;
  context.scale(scale, scale);
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

  const metrics = context.measureText("H");
  const ascent = metrics.fontBoundingBoxAscent;
  const tall = ascent + metrics.fontBoundingBoxDescent;
  const baseline = (first.rect.height * ascent) / tall;

  for (const { char, rect } of letters) {
    context.fillText(char, rect.left - origin.left, baseline);
  }

  const { data } = context.getImageData(0, 0, width, height);
  const points: Point[] = [];

  for (let column = 0; column < width; column += 1) {
    for (let row = 0; row < height; row += 1) {
      if ((data[(row * width + column) * 4 + 3] ?? 0) > SOLID_ALPHA) {
        points.push({
          x: column * STEP,
          y: first.rect.top - origin.top + row * STEP,
        });

        break;
      }
    }
  }

  return toLedges(points, 3);
};

const textLedges = (host: HTMLElement) => {
  const origin = host.getBoundingClientRect();

  return lettersByLine(host).flatMap((line) => lineLedges(line, host, origin));
};

/* ---------- snow that has settled ---------- */

const paintLedge = (
  context: CanvasRenderingContext2D,
  drift: Drift,
  ledge: Ledge,
  amount: number
) => {
  const [first] = ledge;
  const last = ledge.at(-1);

  if (!(first && last)) {
    return;
  }

  const width = last.x - first.x;
  const deepest = Math.min(drift.depth, width * 0.3);
  const shoulder = Math.min(width / 2, deepest * 1.8);
  const under: Point[] = [];
  context.beginPath();

  for (const [i, { x, y }] of ledge.entries()) {
    const side = Math.min(x - first.x, last.x - x);
    const round = Math.sqrt(1 - (1 - clamp(side / shoulder)) ** 2);
    const roll = rolling(x, drift.seed);
    const top = y - deepest * amount * round * (0.55 + 0.45 * roll);

    const hang =
      drift.bite * amount * round * (0.35 + 0.65 * rolling(x * 2.4, roll + 2));

    if (i === 0) {
      context.moveTo(x, top);
    } else {
      context.lineTo(x, top);
    }

    under.push({ x, y: y + hang });
  }

  for (const { x, y } of under.toReversed()) {
    context.lineTo(x, y);
  }

  context.closePath();

  let highest = first.y;
  let lowest = first.y;

  for (const { y } of ledge) {
    highest = Math.min(highest, y);
    lowest = Math.max(lowest, y);
  }

  const shade = context.createLinearGradient(
    0,
    highest - deepest,
    0,
    lowest + drift.bite
  );

  shade.addColorStop(0, "#ffffff");
  shade.addColorStop(0.55, isDark() ? "#e9eff7" : "#f8fafd");
  shade.addColorStop(1, isDark() ? "#a9bad0" : "#b9c8da");
  context.fillStyle = shade;
  context.fill();

  if (!isDark()) {
    // White on a pale page needs an edge to read as snow.
    context.strokeStyle = "rgb(122 142 168 / 34%)";
    context.lineWidth = 0.75;
    context.stroke();
  }
};

const paintDrift = (drift: Drift, amount: number) => {
  const context = drift.canvas.getContext("2d");

  if (!context) {
    return;
  }

  const ratio = pixelRatio();
  const headroom = drift.depth + 4;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, drift.canvas.width, drift.canvas.height);

  if (amount <= 0) {
    return;
  }

  context.setTransform(ratio, 0, 0, ratio, 0, headroom * ratio);

  for (const ledge of drift.ledges) {
    paintLedge(context, drift, ledge, amount);
  }
};

const layDrift = (
  host: HTMLElement,
  ledges: Ledge[],
  size: { bite: number; depth: number }
): Drift => {
  const canvas = makeCanvas("snow-drift");
  const ratio = pixelRatio();
  const headroom = size.depth + 4;
  let bottom = 0;

  for (const { y } of ledges.flat()) {
    bottom = Math.max(bottom, y);
  }

  const height = headroom + bottom + size.bite + 4;
  const width = host.offsetWidth;
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.style.top = `${-headroom}px`;

  return { ...size, canvas, host, ledges, seed: Math.random() * 40 };
};

const layText = (host: HTMLElement) => {
  const size = pixels(getComputedStyle(host).fontSize);

  return layDrift(host, textLedges(host), {
    bite: size * 0.05,
    depth: size * 0.1,
  });
};

const layBox = (
  host: HTMLElement,
  box: HTMLElement,
  size: { bite: number; depth: number }
) => {
  const radius = pixels(getComputedStyle(box).borderTopLeftRadius);

  return layDrift(
    host,
    boxLedges(
      box.getBoundingClientRect(),
      host.getBoundingClientRect(),
      radius
    ),
    size
  );
};

/** Snow along the top of a project's picture, deeper on a big one. */
const layTile = (tile: HTMLElement) => {
  const shot = tile.querySelector<HTMLElement>(".proj-shot");

  if (!shot) {
    return [];
  }

  const size =
    tile.offsetWidth > 600 ? { bite: 9, depth: 20 } : { bite: 6, depth: 13 };

  return [layBox(tile, shot, size)];
};

/* ---------- the greeting that takes the headline's place ---------- */

interface Headline {
  greeting: HTMLElement;
  text: HTMLElement;
  title: HTMLElement;
}

const splitHeadline = (title: HTMLElement): Headline => {
  const text = document.createElement("span");
  text.className = "snow-line";
  text.append(...title.childNodes);

  const greeting = document.createElement("span");
  greeting.className = "snow-greeting";
  greeting.setAttribute("aria-hidden", "true");

  for (const word of GREETING.split(" ")) {
    const part = document.createElement("span");
    part.textContent = word;
    greeting.append(part, " ");
  }

  title.classList.add("snow-title");
  title.append(text, greeting);

  return { greeting, text, title };
};

/** As big as the headline's space allows, on one line or two. */
const fitGreeting = ({ greeting, title }: Headline) => {
  const base = pixels(getComputedStyle(title).fontSize);
  const { height, width } = title.getBoundingClientRect();
  greeting.style.fontSize = `${base}px`;
  greeting.classList.remove("two-lines");
  const one = greeting.getBoundingClientRect();
  greeting.classList.add("two-lines");
  const two = greeting.getBoundingClientRect();
  const oneLine = Math.min(width / one.width, height / one.height);
  const twoLines = Math.min(width / two.width, height / two.height);
  greeting.classList.toggle("two-lines", twoLines > oneLine);
  greeting.style.fontSize = `${base * Math.max(oneLine, twoLines) * 0.98}px`;
};

/* ---------- falling snow ---------- */

interface Flake {
  depth: number;
  phase: number;
  /** How far into the gathering this flake joins, 0 to 1. */
  joins: number;
  x: number;
  y: number;
}

const makeSprite = () => {
  const sprite = document.createElement("canvas");
  const context = sprite.getContext("2d");
  sprite.width = 32;
  sprite.height = 32;

  if (context) {
    const glow = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, "#ffffff");

    if (isDark()) {
      glow.addColorStop(0.35, "rgb(255 255 255 / 90%)");
      glow.addColorStop(1, "rgb(220 232 248 / 0%)");
    } else {
      // White on the snow sky, with just enough cool edge to stand off it.
      glow.addColorStop(0.5, "#ffffff");
      glow.addColorStop(0.72, "rgb(226 234 244 / 70%)");
      glow.addColorStop(1, "rgb(160 178 202 / 0%)");
    }

    context.fillStyle = glow;
    context.fillRect(0, 0, 32, 32);
  }

  return sprite;
};

const makeFlakes = (width: number, height: number): Flake[] => {
  const count = Math.round(Math.min(170, 46 + (width * height) / 9500));

  return Array.from({ length: count }, (_, i) => ({
    depth: i === 0 ? 0.92 : Math.random() ** 1.7,
    joins: (i / count) ** 0.55,
    phase: Math.random() * Math.PI * 2,
    x: i === 0 ? width * 0.62 : Math.random() * width,
    y: i === 0 ? 40 : Math.random() * height * 0.85,
  }));
};

const startSnowfall = (signal: AbortSignal) => {
  const canvas = makeCanvas("snow-fall");
  const context = canvas.getContext("2d");
  let sprite = makeSprite();
  let width = 0;
  let height = 0;
  let flakes: Flake[] = [];

  const resize = () => {
    const ratio = pixelRatio();
    const wider = window.innerWidth !== width;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);

    // Phones resize as the address bar hides: keep the same flakes then.
    if (wider) {
      flakes = makeFlakes(width, height);
    }
  };

  const draw = (seconds: number, delta: number) => {
    if (!context) {
      return;
    }

    context.clearRect(0, 0, width, height);
    const gathered = seconds / GATHER_SECONDS;
    const wind = 9 * Math.sin(seconds * 0.23) + 5;

    for (const flake of flakes) {
      if (flake.joins <= gathered) {
        const near = 0.35 + flake.depth * 0.65;
        const sway = Math.sin(seconds * 0.9 + flake.phase) * 13;
        flake.y += delta * (26 + 82 * near);
        flake.x += delta * near * (wind + sway);

        if (flake.y > height + 12) {
          flake.y = -12;
          flake.x = Math.random() * width;
        }

        if (flake.x > width + 12) {
          flake.x = -12;
        } else if (flake.x < -12) {
          flake.x = width + 12;
        }

        const size = 3.5 + flake.depth * 9;
        const arrived = clamp((seconds - flake.joins * GATHER_SECONDS) / 1.2);
        context.globalAlpha = arrived * (0.45 + 0.55 * near);
        context.drawImage(
          sprite,
          flake.x - size / 2,
          flake.y - size / 2,
          size,
          size
        );
      }
    }
  };

  resize();
  window.addEventListener("resize", resize, { signal });
  document.body.append(canvas);
  signal.addEventListener("abort", () => canvas.remove());

  return {
    clear: () => canvas.remove(),
    draw,
    retint: () => {
      sprite = makeSprite();
    },
  };
};

/* ---------- string lights ---------- */

const svg = (name: string, attributes: Record<string, number | string>) => {
  const element = document.createElementNS(SVG, name);

  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }

  return element;
};

const SAG = 15;

const BULB =
  "M-1.7 3.2h3.4v2.2c1.8 1.1 2.7 2.8 2.7 4.8 0 3-2 5.6-4.4 7.4-2.4-1.8-4.4-4.4-4.4-7.4 0-2 .9-3.7 2.7-4.8z";

const drawLights = (box: SVGSVGElement) => {
  const width = document.documentElement.clientWidth;
  const spans = Math.max(2, Math.round(width / 250));
  const span = width / spans;
  const perSpan = Math.max(4, Math.round(span / 46));
  const total = spans * perSpan;
  let wire = "M0 0";
  const bulbs: SVGElement[] = [];

  for (let i = 0; i < spans; i += 1) {
    wire += `Q${(i + 0.5) * span} ${SAG * 2} ${(i + 1) * span} 0`;
  }

  for (let i = 0; i < total; i += 1) {
    const along = (i + 0.5) / perSpan;
    const t = along % 1;
    const y = 4 * SAG * t * (1 - t);
    const tilt = (t - 0.5) * 16 + (Math.random() - 0.5) * 10;

    const bulb = svg("g", {
      class: "bulb",
      transform: `translate(${along * span} ${y}) rotate(${tilt})`,
    });

    bulb.style.setProperty(
      "--on",
      `${Math.round((i / total) * 850 + Math.random() * 140)}ms`
    );
    bulb.append(
      svg("circle", { class: "halo", cy: 11, fill: "url(#snow-halo)", r: 30 }),
      svg("path", { class: "glass", d: BULB }),
      svg("path", { class: "lit", d: BULB }),
      svg("rect", {
        class: "cap",
        height: 5,
        rx: 1,
        width: 4.4,
        x: -2.2,
        y: -1,
      })
    );
    bulbs.push(bulb);
  }

  const halo = svg("radialGradient", { id: "snow-halo" });
  halo.append(
    svg("stop", { offset: 0, "stop-color": "#ffc46b", "stop-opacity": 0.62 }),
    svg("stop", { offset: 0.35, "stop-color": "#ffae45", "stop-opacity": 0.2 }),
    svg("stop", { offset: 1, "stop-color": "#ff9a2e", "stop-opacity": 0 })
  );

  box.setAttribute("viewBox", `0 0 ${width} 64`);
  box.setAttribute("width", String(width));
  box.replaceChildren(halo, svg("path", { class: "wire", d: wire }), ...bulbs);
};

const hangLights = (header: HTMLElement) => {
  const box = document.createElementNS(SVG, "svg");
  box.setAttribute("class", "snow-lights");
  box.setAttribute("aria-hidden", "true");
  box.setAttribute("height", "64");
  drawLights(box);
  header.append(box);

  return box;
};

/* ---------- wiring ---------- */

export const startFestive = async (signal: AbortSignal) => {
  const header = document.querySelector<HTMLElement>(".site-top");
  const title = document.querySelector<HTMLElement>(".hero h1");
  const button = document.querySelector<HTMLElement>(".hero .btn");
  const tiles = [...document.querySelectorAll<HTMLElement>(".proj-tile")];

  // The letters can only be measured once Inter is in.
  await document.fonts.ready;

  if (signal.aborted || !(header && title && button)) {
    return;
  }

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let still = calm.matches;
  const words = [...title.childNodes];
  const headline = splitHeadline(title);
  const lights = hangLights(header);
  let drifts: Drift[] = [];
  let amount = still ? 1 : 0;

  const paint = () => {
    for (const drift of drifts) {
      paintDrift(drift, amount);
    }
  };

  const lay = () => {
    for (const { canvas } of drifts) {
      canvas.remove();
    }

    fitGreeting(headline);

    drifts = [
      layText(headline.text),
      layText(headline.greeting),
      layBox(button, button, { bite: 4, depth: 7 }),
      ...tiles.flatMap(layTile),
    ];

    // Everything is measured by now, so adding the canvases costs one layout.
    for (const { canvas, host } of drifts) {
      host.classList.add("snow-host");
      host.append(canvas);
    }

    paint();
  };

  lay();

  let laidAt = window.innerWidth;
  let resizing = 0;

  window.addEventListener(
    "resize",
    () => {
      window.clearTimeout(resizing);
      resizing = window.setTimeout(() => {
        if (window.innerWidth !== laidAt) {
          laidAt = window.innerWidth;
          drawLights(lights);
          lay();
        }
      }, RESIZE_MS);
    },
    { signal }
  );

  document.documentElement.classList.add("snowing");

  const snowfall = still ? null : startSnowfall(signal);
  let greetingTimer = 0;
  let dark = isDark();

  const showGreeting = (shown: boolean) =>
    title.classList.toggle("greeted", shown);

  /** After `wait`, shows the greeting or the headline, then keeps swapping. */
  const takeTurns = (greeting: boolean, wait: number) => {
    window.clearTimeout(greetingTimer);
    greetingTimer = window.setTimeout(() => {
      showGreeting(greeting);

      if (greeting || !still) {
        takeTurns(!greeting, greeting ? GREETING_MS : HEADLINE_MS);
      }
    }, wait);
  };

  if (!still) {
    takeTurns(true, FIRST_GREETING_MS);
  }

  // Night falls: the lights come on (in CSS), then the greeting.
  const themeWatcher = new MutationObserver(() => {
    if (isDark() === dark) {
      return;
    }

    dark = isDark();
    snowfall?.retint();
    paint();

    if (dark) {
      takeTurns(true, LIGHTS_ON_MS);
    }
  });

  themeWatcher.observe(document.documentElement, {
    attributeFilter: ["class"],
  });

  let frame = 0;
  let seconds = 0;
  let before = performance.now();

  const tick = (now: number) => {
    // A hidden tab stops the clock; don't jump ahead when it's back.
    const delta = Math.min(0.05, Math.max(0, now - before) / 1000);
    before = now;
    seconds += delta;
    snowfall?.draw(seconds, delta);

    if (amount < 1) {
      amount = easeOut((seconds - SETTLE_DELAY) / SETTLE_SECONDS);
      paint();
    }

    frame = requestAnimationFrame(tick);
  };

  if (!still) {
    frame = requestAnimationFrame(tick);
  }

  // Reduced motion switched on mid-visit: the snow settles where it is.
  calm.addEventListener(
    "change",
    () => {
      if (still || !calm.matches) {
        return;
      }

      still = true;
      amount = 1;
      cancelAnimationFrame(frame);
      window.clearTimeout(greetingTimer);
      snowfall?.clear();
      showGreeting(false);
      paint();
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    document.documentElement.classList.remove("snowing");
    cancelAnimationFrame(frame);
    window.clearTimeout(resizing);
    window.clearTimeout(greetingTimer);
    themeWatcher.disconnect();

    // Usually the page is on its way out, but at midnight on 31 December it
    // stays open: leave nothing behind for the new year.
    lights.remove();
    title.classList.remove("snow-title", "greeted");
    title.replaceChildren(...words);

    for (const { canvas, host } of drifts) {
      canvas.remove();
      host.classList.remove("snow-host");
    }
  });
};
