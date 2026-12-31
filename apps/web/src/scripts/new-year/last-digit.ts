/**
 * Look 1, The last digit. The headline says 2026 until a 7 drops into the
 * year and knocks the 6 out. The 6 falls down the real page, bounces off the
 * button and comes to rest on the first project's picture, where it can be
 * picked up and thrown.
 */

import {
  after,
  clamp,
  make,
  pixels,
  prefersCalm,
  splitHeadline,
  takeTurns,
} from "./stage";

const GRAVITY = 2600;
const BOUNCE = 0.42;
const GRIP = 0.35;
const STEP = 1 / 240;
const RAYS = 32;
const READ_MS = 1500;
const DROP_MS = 460;

interface Point {
  x: number;
  y: number;
}

interface Solid {
  bottom: number;
  element?: HTMLElement;
  left: number;
  right: number;
  top: number;
}

interface Body extends Point {
  angle: number;
  /** Resting: no need to draw until something moves it. */
  asleep: boolean;
  held: boolean;
  spin: number;
  still: number;
  vx: number;
  vy: number;
}

/** The outline of the 6 as seen from its middle, read from its own ink. */
const readOutline = (digit: HTMLElement) => {
  const { offsetHeight: height, offsetWidth: width } = digit;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const middle = { x: width / 2, y: height / 2 };

  if (!context) {
    return { middle, outline: [] };
  }

  const style = getComputedStyle(digit);
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const metrics = context.measureText("6");
  const up = metrics.fontBoundingBoxAscent;
  const down = metrics.fontBoundingBoxDescent;
  context.fillText(
    "6",
    (width - metrics.width) / 2,
    (height - up - down) / 2 + up
  );
  const { data } = context.getImageData(0, 0, width, height);

  const inked = (x: number, y: number) =>
    (data[(Math.round(y) * width + Math.round(x)) * 4 + 3] ?? 0) > 110;

  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (inked(x, y)) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }

  middle.x = (left + right) / 2;
  middle.y = (top + bottom) / 2;
  const reach = Math.hypot(width, height) / 2;

  const outline = Array.from({ length: RAYS }, (_, i): Point => {
    const angle = (i / RAYS) * Math.PI * 2;
    let far = 0;

    for (let r = 0; r < reach; r += 0.5) {
      const x = middle.x + Math.cos(angle) * r;
      const y = middle.y + Math.sin(angle) * r;

      if (x >= 0 && x < width && y >= 0 && y < height && inked(x, y)) {
        far = r;
      }
    }

    return { x: Math.cos(angle) * far, y: Math.sin(angle) * far };
  });

  return { middle, outline };
};

const bump = (element: HTMLElement, by: number) => {
  element.animate(
    [
      { transform: "translateY(0)" },
      {
        easing: "cubic-bezier(0.3, 0, 0.3, 1)",
        transform: `translateY(${by}px)`,
      },
      { transform: "translateY(0)" },
    ],
    { duration: 320, easing: "cubic-bezier(0.1, 0.9, 0.3, 1)" }
  );
};

export const startLastDigit = async (signal: AbortSignal) => {
  const title = document.querySelector<HTMLElement>(".hero h1");
  const button = document.querySelector<HTMLElement>(".hero .btn");
  await document.fonts.ready;

  if (signal.aborted || !(title && button)) {
    return;
  }

  const calm = prefersCalm();
  const headline = splitHeadline(title, signal);

  /* ---------- the year, letter by letter ---------- */

  const letters = (text: string) =>
    [...text].map((char) => {
      const letter = document.createElement("span");
      letter.className = "ny-letter";
      letter.textContent = char === " " ? "\u00A0" : char;

      return letter;
    });

  const slot = document.createElement("span");
  slot.className = "ny-letter ny-slot";
  const six = document.createElement("span");
  six.textContent = "6";
  const seven = document.createElement("span");
  seven.className = "ny-seven";
  seven.textContent = "7";
  slot.append(six, seven);

  const welcome = document.createElement("span");
  welcome.append(...letters("Welcome to"));
  const year = document.createElement("span");
  year.className = "ny-year";
  year.append(...letters("202"), slot, ...letters("."));
  headline.say([welcome, year]);

  /* ---------- the 6 as something solid ---------- */

  const layer = make("div", "ny-layer");
  const loose = make("div", "ny-six");
  loose.textContent = "6";
  layer.append(loose);
  document.body.append(layer);

  const body: Body = {
    angle: 0,
    asleep: true,
    held: false,
    spin: 0,
    still: 0,
    vx: 0,
    vy: 0,
    x: 0,
    y: 0,
  };

  let middle: Point = { x: 0, y: 0 };
  let outline: Point[] = [];
  let solids: Solid[] = [];
  let inertia = 1;

  const measure = () => {
    const { scrollX, scrollY } = window;

    const toSolid = (element: HTMLElement): Solid => {
      const box = element.getBoundingClientRect();

      return {
        bottom: box.bottom + scrollY,
        element,
        left: box.left + scrollX,
        right: box.right + scrollX,
        top: box.top + scrollY,
      };
    };

    const width = document.documentElement.clientWidth;
    const height = document.documentElement.scrollHeight;

    // On a phone the 6 stays over the pictures, not half off the screen.
    const edge = width < 760 ? toSolid(button).left : 0;

    solids = [
      toSolid(button),
      ...[...document.querySelectorAll<HTMLElement>(".proj-shot")].map(toSolid),
      { bottom: height, left: -400, right: edge, top: -4000 },
      { bottom: height, left: width - edge, right: width + 400, top: -4000 },
      { bottom: height + 400, left: -400, right: width + 400, top: height },
    ];
  };

  const shape = () => {
    const style = getComputedStyle(headline.greeting);
    loose.style.fontSize = style.fontSize;
    ({ middle, outline } = readOutline(loose));
    loose.style.transformOrigin = `${middle.x}px ${middle.y}px`;

    inertia =
      outline.reduce((sum, { x, y }) => sum + x * x + y * y, 0) /
      Math.max(1, outline.length) /
      1.6;
  };

  const collide = (solid: Solid) => {
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    let deepest = 0;
    let normal: Point = { x: 0, y: -1 };
    const touching: Point[] = [];

    for (const point of outline) {
      const rx = point.x * cos - point.y * sin;
      const ry = point.x * sin + point.y * cos;
      const x = body.x + rx;
      const y = body.y + ry;

      if (
        x > solid.left &&
        x < solid.right &&
        y > solid.top &&
        y < solid.bottom
      ) {
        const sides = [
          { depth: y - solid.top, x: 0, y: -1 },
          { depth: x - solid.left, x: -1, y: 0 },
          { depth: solid.right - x, x: 1, y: 0 },
          { depth: solid.bottom - y, x: 0, y: 1 },
        ].toSorted((a, b) => a.depth - b.depth);

        const [near] = sides;
        touching.push({ x: rx, y: ry });

        if (near && near.depth > deepest) {
          deepest = near.depth;
          normal = near;
        }
      }
    }

    if (touching.length === 0) {
      return;
    }

    body.x += normal.x * deepest * 0.8;
    body.y += normal.y * deepest * 0.8;
    let hit = 0;

    for (const { x: rx, y: ry } of touching) {
      const px = body.vx - body.spin * ry;
      const py = body.vy + body.spin * rx;
      const into = px * normal.x + py * normal.y;

      if (into < 0) {
        const arm = rx * normal.y - ry * normal.x;
        const give = into < -90 ? BOUNCE : 0;

        const push =
          (-(1 + give) * into) / (1 + (arm * arm) / inertia) / touching.length;

        body.vx += normal.x * push;
        body.vy += normal.y * push;
        body.spin += (arm * push) / inertia;
        hit = Math.max(hit, -into);

        const tx = -normal.y;
        const ty = normal.x;
        const slide = px * tx + py * ty;
        const along = rx * ty - ry * tx;
        const stop = -slide / (1 + (along * along) / inertia) / touching.length;
        const drag = clamp(stop, -GRIP * push, GRIP * push);
        body.vx += tx * drag;
        body.vy += ty * drag;
        body.spin += (along * drag) / inertia;
      }
    }

    body.spin *= 0.994;
    body.vx *= 0.998;

    if (hit > 260 && normal.y < 0 && solid.element === button) {
      bump(button, clamp(hit / 160, 2, 7));
    }
  };

  const step = () => {
    body.vy += GRAVITY * STEP;
    body.x += body.vx * STEP;
    body.y += body.vy * STEP;
    body.angle += body.spin * STEP;

    for (const solid of solids) {
      collide(solid);
    }

    const moving =
      Math.hypot(body.vx, body.vy) > 26 || Math.abs(body.spin) > 0.3;

    body.still = moving ? 0 : body.still + STEP;
    body.asleep = body.still > 0.6;
  };

  const place = () => {
    loose.style.transform = `translate(${body.x - middle.x}px, ${
      body.y - middle.y
    }px) rotate(${body.angle}rad)`;
  };

  let frame = 0;
  let before = 0;
  let owed = 0;

  const tick = (now: number) => {
    owed = Math.min(0.05, owed + Math.max(0, now - before) / 1000);
    before = now;

    if (!body.held) {
      while (owed >= STEP && !body.asleep) {
        step();
        owed -= STEP;
      }
    }

    place();
    frame = body.asleep && !body.held ? 0 : requestAnimationFrame(tick);
  };

  const wake = () => {
    body.asleep = false;
    body.still = 0;

    if (!frame) {
      before = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  /* ---------- picking it up ---------- */

  let trail: { at: number; x: number; y: number }[] = [];
  let grip: Point = { x: 0, y: 0 };

  loose.addEventListener("pointerdown", (event) => {
    loose.setPointerCapture(event.pointerId);
    measure();
    body.held = true;
    grip = { x: body.x - event.pageX, y: body.y - event.pageY };
    trail = [{ at: event.timeStamp, x: body.x, y: body.y }];
    wake();
  });

  loose.addEventListener("pointermove", (event) => {
    if (!body.held) {
      return;
    }

    body.x = event.pageX + grip.x;
    body.y = event.pageY + grip.y;
    trail = [
      ...trail.filter(({ at }) => event.timeStamp - at < 90),
      { at: event.timeStamp, x: body.x, y: body.y },
    ];
  });

  const release = () => {
    if (!body.held) {
      return;
    }

    body.held = false;
    const [first] = trail;
    const last = trail.at(-1);

    if (first && last && last.at > first.at) {
      const seconds = (last.at - first.at) / 1000;
      body.vx = clamp((last.x - first.x) / seconds, -2600, 2600);
      body.vy = clamp((last.y - first.y) / seconds, -2600, 2600);
      body.spin = body.vx / 160;
    } else {
      body.vx = 0;
      body.vy = 0;
    }

    wake();
  };

  loose.addEventListener("pointerup", release);
  loose.addEventListener("pointercancel", release);

  /* ---------- the year changes ---------- */

  const knock = () => {
    shape();
    measure();
    const from = six.getBoundingClientRect();
    const size = pixels(getComputedStyle(headline.greeting).fontSize);
    six.style.visibility = "hidden";
    body.x = from.left + window.scrollX + middle.x;
    body.y = from.top + window.scrollY + middle.y;
    body.vy = 520;

    // Aim for the end of the button, then let the page decide the rest.
    const target = button.getBoundingClientRect();
    const drop = Math.max(
      20,
      target.top + window.scrollY - size * 0.36 - body.y
    );

    const seconds =
      (Math.sqrt(body.vy * body.vy + 2 * GRAVITY * drop) - body.vy) / GRAVITY;

    const aim = target.right + window.scrollX - size * 0.04;
    body.vx = clamp((aim - body.x) / seconds, -900, 900);
    body.spin = body.vx / 150 || 2;
    loose.style.visibility = "visible";
  };

  const land = () => {
    knock();
    place();
    wake();

    const hitAt = slot.getBoundingClientRect();
    const { height } = hitAt;

    slot.animate(
      [
        { transform: "translateY(0)" },
        { offset: 0.22, transform: `translateY(${height * 0.09}px)` },
        { offset: 0.55, transform: `translateY(${height * -0.02}px)` },
        { transform: "translateY(0)" },
      ],
      { duration: 480, easing: "ease-out" }
    );

    // The knock travels along the line, weaker the further it goes.
    for (const letter of headline.greeting.querySelectorAll<HTMLElement>(
      ".ny-letter:not(.ny-slot)"
    )) {
      const box = letter.getBoundingClientRect();

      const away =
        Math.hypot(box.left - hitAt.left, (box.top - hitAt.top) * 1.4) / height;

      const hop = (height * 0.17) / (1 + away * 0.9);

      letter.animate(
        [
          { transform: "translateY(0) rotate(0)" },
          {
            easing: "cubic-bezier(0.5, 0, 0.8, 0.5)",
            offset: 0.36,
            transform: `translateY(${-hop}px) rotate(${-hop * 0.12}deg)`,
          },
          { offset: 0.78, transform: "translateY(1.5px) rotate(0)" },
          { transform: "translateY(0) rotate(0)" },
        ],
        {
          delay: away * 26,
          duration: 430,
          easing: "cubic-bezier(0.2, 0.7, 0.4, 1)",
        }
      );
    }

    after(2400, signal, () =>
      takeTurns(headline, signal, { greeting: 2900, headline: 6500 })
    );
  };

  const settleNow = () => {
    seven.style.visibility = "visible";
    knock();

    for (let i = 0; i < 6000 && (i === 0 || !body.asleep); i += 1) {
      body.asleep = false;
      step();
    }

    place();
  };

  if (calm) {
    settleNow();
  } else {
    after(500, signal, () => headline.show(true));
    after(500 + READ_MS, signal, () => {
      seven.style.visibility = "visible";
      const box = slot.getBoundingClientRect();

      const fall = seven.animate(
        [
          {
            transform: `translateY(${-(Math.max(0, box.top) + box.height * 1.3)}px)`,
          },
          { transform: `translateY(${box.height * -0.5}px)` },
        ],
        { duration: DROP_MS, easing: "cubic-bezier(0.55, 0, 1, 0.75)" }
      );

      fall.addEventListener("finish", () => {
        if (!signal.aborted) {
          seven.animate(
            [
              { transform: `translateY(${box.height * -0.5}px)` },
              { transform: "translateY(0)" },
            ],
            { duration: 70, easing: "linear" }
          );
          land();
        }
      });
    });
  }

  let laidAt = window.innerWidth;

  window.addEventListener(
    "resize",
    () => {
      if (window.innerWidth === laidAt || !loose.style.visibility) {
        return;
      }

      // The page moved under it: put it back above the first picture.
      const share = body.x / laidAt;
      laidAt = window.innerWidth;
      shape();
      measure();
      const shelf = document.querySelector<HTMLElement>(".proj-shot");
      const top = shelf?.getBoundingClientRect().top ?? 0;
      body.x = share * laidAt;
      body.y = top + window.scrollY - middle.y;
      body.vx = 0;
      body.vy = 0;
      wake();
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    layer.remove();
  });
};
