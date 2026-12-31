/**
 * Numbers held together by sparks, the way the 2027 homepage writes its year.
 * Each character's real text stays in the page; a canvas draws over it. When
 * one changes, its sparks fly to the new shape and a few get away.
 *
 * With reduced motion the numbers are still made of dots, but nothing flies,
 * scatters or glows: a new shape simply replaces the old one.
 */

type Rgb = readonly [number, number, number];

interface Point {
  x: number;
  y: number;
}

interface Spark extends Point {
  /** 1 right after it's thrown, cooling to 0 in its own colour. */
  heat: number;
  home: Point;
  hue: Rgb;
  vx: number;
  vy: number;
}

interface Stray extends Point {
  hue: Rgb;
  left: number;
  life: number;
  vx: number;
  vy: number;
}

interface Cell {
  character: string;
  element: HTMLElement;
  sparks: Spark[];
}

export interface SparkText {
  /** Changes one character; `force` throws its sparks outward first. */
  set: (index: number, character: string, force?: number) => void;
}

interface Options {
  /** Gold by day too, where the numbers are ink otherwise. */
  gold?: boolean;
  signal: AbortSignal;
}

const GOLD: Rgb = [255, 201, 112];
const INK: Rgb = [23, 23, 23];

/** GOLD disappears on white, so by day it's three deeper shades, like leaf. */
const DAY_GOLD: readonly Rgb[] = [
  [196, 134, 14],
  [168, 108, 0],
  [138, 86, 0],
];

/** The homepage's firework colours, by night and in ink by day. */
const NIGHT_HUES: readonly Rgb[] = [
  [255, 122, 84],
  [120, 230, 160],
  [246, 240, 228],
  [130, 170, 255],
];

const DAY_HUES: readonly Rgb[] = [
  [226, 62, 32],
  [0, 128, 82],
  [38, 70, 205],
  [222, 138, 0],
];

const PULL = 120;
const CALM_DOWN = 15;
const REACH = 64;

const pick = (hues: readonly Rgb[]): Rgb =>
  hues[Math.floor(Math.random() * hues.length)] ?? GOLD;

const paint = (rgb: Rgb, alpha = 1) => `rgb(${rgb.join(" ")} / ${alpha})`;

const blend = (from: Rgb, to: Rgb, share: number): Rgb => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
  from[2] + (to[2] - from[2]) * share,
];

const shuffled = <T>(list: readonly T[]) =>
  list
    .map((item) => ({ item, order: Math.random() }))
    .toSorted((a, b) => a.order - b.order)
    .map(({ item }) => item);

/** Points spread over a character's ink, inside a box of this size. */
const pointsIn = (
  character: string,
  size: number,
  gap: number,
  box: { height: number; width: number }
): Point[] => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context || box.width < 1 || box.height < 1) {
    return [];
  }

  canvas.width = Math.ceil(box.width);
  canvas.height = Math.ceil(box.height);
  context.font = `640 ${size}px "Inter Variable", Inter, sans-serif`;
  context.textAlign = "center";
  context.fillText(character, box.width / 2, (box.height + size * 0.727) / 2);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const points: Point[] = [];

  for (let y = gap / 2; y < canvas.height; y += gap) {
    for (let x = gap / 2; x < canvas.width; x += gap) {
      const px = Math.round(x + (Math.random() - 0.5) * gap * 0.55);
      const py = Math.round(y + (Math.random() - 0.5) * gap * 0.55);

      if ((data[(py * canvas.width + px) * 4 + 3] ?? 0) > 120) {
        points.push({ x: px, y: py });
      }
    }
  }

  return points;
};

/** A soft round glow, drawn once and stamped under every spark. */
const makeGlow = (rgb: Rgb) => {
  const glow = document.createElement("canvas");
  glow.width = 32;
  glow.height = 32;
  const context = glow.getContext("2d");

  if (context) {
    const fill = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    fill.addColorStop(0, paint(rgb, 0.34));
    fill.addColorStop(1, paint(rgb, 0));
    context.fillStyle = fill;
    context.fillRect(0, 0, 32, 32);
  }

  return glow;
};

export const sparkText = (
  host: HTMLElement,
  { gold = false, signal }: Options
): SparkText => {
  const root = document.documentElement;
  const calmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.className = "spark-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  const glow = makeGlow(GOLD);
  const isNight = () => root.classList.contains("dark");

  const cells: Cell[] = [
    ...host.querySelectorAll<HTMLElement>("[data-spark]"),
  ].map((element) => ({
    character: element.textContent,
    element,
    sparks: [],
  }));

  let strays: Stray[] = [];
  let pointer: Point | null = null;
  let gap = 5;
  let size = 0;
  let bleed = 0;
  let width = 0;
  let height = 0;
  let frame = 0;
  let before = 0;
  let visible = false;
  let arrived = false;

  const homesFor = ({ character, element }: Cell) => {
    const from = host.getBoundingClientRect();
    const box = element.getBoundingClientRect();

    return shuffled(pointsIn(character, size, gap, box)).map(({ x, y }) => ({
      x: x + box.left - from.left + bleed,
      y: y + box.top - from.top + bleed,
    }));
  };

  const draw = () => {
    if (!context) {
      return;
    }

    const dark = isNight();
    const byDay = gold ? DAY_GOLD : [INK];
    const shades = dark ? [GOLD] : byDay;
    const radius = gap * 0.37;
    const glows = dark && !calmQuery.matches;
    context.clearRect(0, 0, width, height);

    if (glows) {
      const reach = gap * 1.5;

      for (const { sparks } of cells) {
        for (const { x, y } of sparks) {
          context.drawImage(glow, x - reach, y - reach, reach * 2, reach * 2);
        }
      }
    }

    for (const [turn, shade] of shades.entries()) {
      context.fillStyle = paint(shade);
      context.beginPath();

      for (const { sparks } of cells) {
        for (const [index, { heat, x, y }] of sparks.entries()) {
          if (heat <= 0 && index % shades.length === turn) {
            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, Math.PI * 2);
          }
        }
      }

      context.fill();
    }

    for (const { sparks } of cells) {
      for (const [index, { heat, hue, x, y }] of sparks.entries()) {
        const base = shades[index % shades.length] ?? GOLD;

        if (heat > 0) {
          context.fillStyle = paint(blend(base, hue, Math.min(1, heat * 1.6)));
          context.beginPath();
          context.arc(x, y, radius, 0, Math.PI * 2);
          context.fill();
        }
      }
    }

    context.lineCap = "round";

    for (const { hue, left, life, vx, vy, x, y } of strays) {
      const share = left / life;
      context.strokeStyle = paint(hue, Math.min(1, share * 1.6));
      context.lineWidth = Math.max(0.6, radius * 1.5 * share);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - vx * 0.06, y - vy * 0.06);
      context.stroke();
    }
  };

  /** Moves everything on by `delta` seconds; false once it has all settled. */
  const step = (delta: number) => {
    let moving = false;
    const slow = Math.exp(-CALM_DOWN * delta);

    for (const { sparks } of cells) {
      for (const spark of sparks) {
        const awayX = spark.home.x - spark.x;
        const awayY = spark.home.y - spark.y;
        spark.vx = (spark.vx + awayX * PULL * delta) * slow;
        spark.vy = (spark.vy + awayY * PULL * delta) * slow;

        if (pointer) {
          const dx = spark.x - pointer.x;
          const dy = spark.y - pointer.y;
          const far = Math.hypot(dx, dy) || 1;

          if (far < REACH) {
            const push = (1 - far / REACH) * 5200 * delta;
            spark.vx += (dx / far) * push;
            spark.vy += (dy / far) * push;
          }
        }

        spark.x += spark.vx * delta;
        spark.y += spark.vy * delta;
        spark.heat = Math.max(0, spark.heat - delta * 1.3);

        if (
          spark.heat > 0 ||
          Math.abs(awayX) + Math.abs(awayY) > 0.4 ||
          Math.abs(spark.vx) + Math.abs(spark.vy) > 3
        ) {
          moving = true;
        }
      }
    }

    strays = strays.filter((stray) => {
      const drag = Math.exp(-1.9 * delta);
      stray.vx *= drag;
      stray.vy = stray.vy * drag + 150 * delta;
      stray.x += stray.vx * delta;
      stray.y += stray.vy * delta;
      stray.left -= delta;

      return stray.left > 0;
    });

    return moving || strays.length > 0;
  };

  const loop = (now: number) => {
    const delta = Math.min(0.032, Math.max(0.001, (now - before) / 1000));
    before = now;
    const moving = step(delta);
    draw();
    frame = moving && visible ? requestAnimationFrame(loop) : 0;
  };

  const wake = () => {
    if (frame === 0 && visible && !signal.aborted) {
      before = performance.now();
      frame = requestAnimationFrame(loop);
    }
  };

  /** Everything straight to its place, with nothing in flight. */
  const settle = () => {
    strays = [];

    for (const cell of cells) {
      cell.sparks = homesFor(cell).map((home) => ({
        heat: 0,
        home,
        hue: GOLD,
        vx: 0,
        vy: 0,
        x: home.x,
        y: home.y,
      }));
    }
  };

  /** The first time it's seen, the sparks burst up from below and gather. */
  const arrive = () => {
    arrived = true;

    if (calmQuery.matches) {
      return;
    }

    const hues = isNight() ? NIGHT_HUES : DAY_HUES;

    for (const { sparks } of cells) {
      const hue = pick(hues);

      for (const spark of sparks) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 200 + Math.random() * 900;
        spark.x = spark.home.x + (Math.random() - 0.5) * size * 0.5;
        spark.y = height - bleed * 0.6;
        spark.vx = Math.cos(angle) * speed;
        spark.vy = -Math.abs(Math.sin(angle)) * speed * 1.4;
        spark.heat = 0.7 + Math.random() * 0.5;
        spark.hue = hue;
      }
    }

    wake();
  };

  const layout = () => {
    const [first] = cells;

    if (!first) {
      return;
    }

    const box = host.getBoundingClientRect();
    size = Number(getComputedStyle(first.element).fontSize.replace("px", ""));
    gap = Math.max(2.7, size / 27);
    // Room for sparks that get away, without widening the page.
    bleed = Math.round(Math.max(8, Math.min(90, size * 0.6, box.left)));
    width = box.width + bleed * 2;
    height = box.height + bleed * 2;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.style.left = `${-bleed}px`;
    canvas.style.top = `${-bleed}px`;
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    settle();
    draw();
  };

  const set = (index: number, character: string, force = 0) => {
    const cell = cells[index];

    if (!cell || cell.character === character) {
      return;
    }

    cell.character = character;
    cell.element.textContent = character;

    if (!canvas.isConnected) {
      return;
    }

    if (calmQuery.matches || !visible) {
      settle();
      draw();

      return;
    }

    const hues = isNight() ? NIGHT_HUES : DAY_HUES;
    const hue = pick(hues);
    const homes = homesFor(cell);
    const spare = cell.sparks;
    const [origin] = shuffled(spare);

    // Each new place takes the nearest spark, so shared strokes barely move.
    cell.sparks = homes.map((home) => {
      let best = -1;
      let nearest = Number.POSITIVE_INFINITY;

      for (const [i, { x, y }] of spare.entries()) {
        const far = (x - home.x) ** 2 + (y - home.y) ** 2;

        if (far < nearest) {
          nearest = far;
          best = i;
        }
      }

      const [taken] = best === -1 ? [] : spare.splice(best, 1);

      if (!taken) {
        return {
          heat: 1,
          home,
          hue,
          vx: 0,
          vy: 0,
          x: origin?.x ?? home.x,
          y: origin?.y ?? home.y,
        };
      }

      const moved = nearest > (gap * 1.6) ** 2;

      return {
        ...taken,
        heat: moved || force > 0 ? 1 : taken.heat,
        home,
        hue: moved || force > 0 ? hue : taken.hue,
      };
    });

    const middle = {
      x: cell.sparks.reduce((sum, { home }) => sum + home.x, 0) / homes.length,
      y: cell.sparks.reduce((sum, { home }) => sum + home.y, 0) / homes.length,
    };

    if (force > 0) {
      for (const spark of cell.sparks) {
        const dx = spark.x - middle.x;
        const dy = spark.y - middle.y;
        const far = Math.hypot(dx, dy) || 1;
        const speed = force * (0.4 + Math.random());
        spark.vx += (dx / far) * speed;
        spark.vy += (dy / far) * speed;
      }
    }

    // The ones left over get away, with a few more so no change is silent.
    const away = [
      ...spare,
      ...shuffled(cell.sparks).slice(0, force > 0 ? 34 : 5),
    ].slice(0, force > 0 ? 60 : 26);

    for (const { x, y } of away) {
      const angle = Math.atan2(y - middle.y, x - middle.x);
      const speed = (force > 0 ? 260 : 110) * (0.5 + Math.random());
      const life = 0.6 + Math.random() * 0.7;
      strays.push({
        hue,
        left: life,
        life,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        x,
        y,
      });
    }

    wake();
  };

  const follow = (event: PointerEvent) => {
    if (event.pointerType === "touch" || calmQuery.matches) {
      return;
    }

    const box = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
    wake();
  };

  const release = () => {
    pointer = null;
    wake();
  };

  const start = async () => {
    // Drawing before the font loads would trace the wrong shapes.
    await document.fonts.load('640 40px "Inter Variable"', "0123456789");

    if (signal.aborted || !context) {
      return;
    }

    host.append(canvas);
    host.classList.add("sparked");
    layout();

    const resize = new ResizeObserver(() => {
      layout();
    });

    resize.observe(host);

    const seen = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? false;

        if (!visible) {
          return;
        }

        if (arrived) {
          settle();
          draw();
        } else {
          arrive();
        }
      },
      { threshold: 0.2 }
    );

    seen.observe(host);

    const themed = new MutationObserver(draw);
    themed.observe(root, { attributeFilter: ["class"], attributes: true });

    host.addEventListener("pointermove", follow, { signal });
    host.addEventListener("pointerleave", release, { signal });

    signal.addEventListener("abort", () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      themed.disconnect();
    });
  };

  void start();

  return { set };
};
