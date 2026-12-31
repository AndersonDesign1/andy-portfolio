/**
 * A sky to send fireworks up in: one canvas over the page that only draws
 * while something is in the air. By night the sparks are light, by day they
 * are ink. It can also hold still, for people who don't want movement.
 */

export type Rgb = readonly [number, number, number];

export interface Point {
  x: number;
  y: number;
}

export interface Spark extends Point {
  age: number;
  color: Rgb;
  drag: number;
  /** Where the spark rests when it is part of a number. */
  home: Point | null;
  life: number;
  size: number;
  vx: number;
  vy: number;
}

interface Rocket extends Point {
  color: Rgb;
  power: number;
  vx: number;
  vy: number;
}

/** The light a burst throws on the page. It swells first, so nothing flashes. */
export interface Glow extends Point {
  age: number;
  color: Rgb;
  power: number;
}

export interface Flight {
  /** How high it bursts, in pixels from the top of the window. */
  at: Point;
  /** Where it takes off. */
  from: number;
  /** 1 is a full burst. */
  power: number;
}

const GOLD: Rgb = [255, 201, 112];
const INK: Rgb = [23, 23, 23];

const NIGHT: readonly Rgb[] = [
  GOLD,
  [255, 122, 84],
  [120, 230, 160],
  [246, 240, 228],
  [130, 170, 255],
];

const DAY: readonly Rgb[] = [
  INK,
  [226, 62, 32],
  [0, 128, 82],
  [38, 70, 205],
  [222, 138, 0],
];

const ROCKET_GRAVITY = 620;
const SPARK_GRAVITY = 150;
const TAIL_SECONDS = 0.085;
const SWELL_SECONDS = 0.22;
const GLOW_FADE = 1.9;

/** Bursts wait for each other this long, so the page never flickers. */
const BURST_REST_MS = 500;

/** Rockets burst when they've slowed to this. */
const SPENT = -40;
const LONGEST_FRAME = 0.04;
const TURN = Math.PI * 2;

export const isDark = () => document.documentElement.classList.contains("dark");

export const clamp = (value: number) => Math.min(1, Math.max(0, value));

const css = (color: Rgb) => `rgb(${color.join(" ")})`;

const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);

const anyColor = () => {
  const colors = isDark() ? NIGHT : DAY;

  return colors[Math.floor(Math.random() * colors.length)] ?? GOLD;
};

export const numberColor = () => (isDark() ? GOLD : INK);

export const glowLevel = ({ age, power }: Glow) =>
  power * clamp(age / SWELL_SECONDS) * Math.exp(-GLOW_FADE * age);

const burstSparks = (center: Point, color: Rgb, power: number): Spark[] => {
  const inner = anyColor();
  const full = window.innerWidth < 760 ? 80 : 130;

  return Array.from({ length: Math.round(full * power ** 0.6) }, (_, i) => {
    const angle = Math.random() * TURN;
    const inside = i % 3 === 0;
    const reach = (inside ? 0.55 : 1) * Math.sqrt(power);
    const speed = (300 + Math.random() * 90) * reach;

    return {
      age: 0,
      color: inside ? inner : color,
      drag: 2.1,
      home: null,
      life: 1.2 + Math.random() * 1.1,
      size: 5 + Math.random() * 5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      ...center,
    };
  });
};

const moveSpark = (spark: Spark, delta: number) => {
  spark.age += delta;

  if (spark.home) {
    // A spring to its place in the number.
    const calm = Math.exp(-7.5 * delta);
    spark.vx = (spark.vx + (spark.home.x - spark.x) * 46 * delta) * calm;
    spark.vy = (spark.vy + (spark.home.y - spark.y) * 46 * delta) * calm;
  } else {
    const slow = Math.exp(-spark.drag * delta);
    spark.vx *= slow;
    spark.vy = spark.vy * slow + SPARK_GRAVITY * delta;
  }

  spark.x += spark.vx * delta;
  spark.y += spark.vy * delta;
};

/** A soft round light, drawn once per color and stamped on every spark. */
const makeHalo = (color: Rgb) => {
  const halo = document.createElement("canvas");
  halo.width = 48;
  halo.height = 48;
  const context = halo.getContext("2d");
  const rgb = color.join(" ");

  if (context) {
    const fill = context.createRadialGradient(24, 24, 0, 24, 24, 24);
    fill.addColorStop(0, "#ffffff");
    fill.addColorStop(0.14, `rgb(${rgb} / 95%)`);
    fill.addColorStop(0.4, `rgb(${rgb} / 24%)`);
    fill.addColorStop(1, `rgb(${rgb} / 0%)`);
    context.fillStyle = fill;
    context.fillRect(0, 0, 48, 48);
  }

  return halo;
};

const halos = new Map<string, HTMLCanvasElement>();

const haloFor = (color: Rgb) => {
  const key = color.join(",");
  const halo = halos.get(key) ?? makeHalo(color);
  halos.set(key, halo);

  return halo;
};

const drawSpark = (
  context: CanvasRenderingContext2D,
  spark: Spark,
  strength: number
) => {
  const { color, home, size, vx, vy, x, y } = spark;
  const left = 1 - spark.age / spark.life;
  const dark = isDark();

  const twinkle =
    home && dark ? 0.72 + 0.28 * Math.sin(spark.age * 9 + home.x * 1.7) : 1;

  context.globalAlpha = clamp(left * 1.7) * twinkle * strength;

  if (home) {
    context.fillStyle = css(color);
    context.beginPath();
    context.arc(x, y, size * 0.28, 0, TURN);
    context.fill();
  } else {
    // A stroke of light, or of ink by day, that shortens as it slows.
    context.strokeStyle = css(color);
    context.lineWidth = Math.max(0.6, size * 0.34 * left);
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x - vx * TAIL_SECONDS, y - vy * TAIL_SECONDS);
    context.stroke();
  }

  if (dark) {
    context.globalAlpha *= 0.75;
    context.drawImage(haloFor(color), x - size, y - size, size * 2, size * 2);
  }
};

const drawRocket = (
  context: CanvasRenderingContext2D,
  rocket: Rocket,
  strength: number
) => {
  context.globalAlpha = 0.9 * strength;
  context.strokeStyle = css(rocket.color);
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(rocket.x, rocket.y);
  context.lineTo(rocket.x - rocket.vx * 0.06, rocket.y - rocket.vy * 0.06);
  context.stroke();
};

interface SkyOptions {
  /** Called on every frame, with the light in the air (none when it's over). */
  onGlow?: (glows: readonly Glow[]) => void;
  /** Nothing moves: what is added is drawn once, part of the page. */
  still: boolean;
  /** 1 is full strength, less is fainter. */
  strength: number;
}

export const createSky = (signal: AbortSignal, options: SkyOptions) => {
  const { onGlow, still, strength } = options;
  const canvas = document.createElement("canvas");
  canvas.className = still ? "ny-sky still" : "ny-sky";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const context = canvas.getContext("2d");

  let sparks: Spark[] = [];
  let rockets: Rocket[] = [];
  let glows: Glow[] = [];
  let frame = 0;
  let before = 0;
  let scrolled = 0;
  let lastGlow = Number.NEGATIVE_INFINITY;

  const paint = () => {
    if (!context) {
      return;
    }

    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    context.globalCompositeOperation = isDark() ? "lighter" : "source-over";
    context.lineCap = "round";

    for (const rocket of rockets) {
      drawRocket(context, rocket, strength);
    }

    for (const spark of sparks) {
      drawSpark(context, spark, strength);
    }
  };

  const resize = () => {
    const ratio = pixelRatio();
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);

    // Setting the size wipes the canvas, even to the size it has.
    if (canvas.width === width && canvas.height === height) {
      return;
    }

    canvas.width = width;
    canvas.height = height;
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);

    if (still) {
      paint();
    }
  };

  const burst = (center: Point, color: Rgb, power: number) => {
    sparks.push(...burstSparks(center, color, power));
    glows.push({ age: 0, color, power: Math.sqrt(power), ...center });
    lastGlow = before;
  };

  /** What's in the air belongs to the page, so it scrolls with it. */
  const followScroll = () => {
    const moved = window.scrollY - scrolled;
    scrolled = window.scrollY;

    if (moved === 0) {
      return;
    }

    for (const thing of [...rockets, ...sparks, ...glows]) {
      thing.y -= moved;
    }

    for (const { home } of sparks) {
      if (home) {
        home.y -= moved;
      }
    }
  };

  const move = (delta: number) => {
    // A spent rocket hangs where it is until it's its turn to burst.
    for (const rocket of rockets.filter(({ vy }) => vy <= SPENT)) {
      rocket.vy += ROCKET_GRAVITY * delta;
      rocket.x += rocket.vx * delta;
      rocket.y += rocket.vy * delta;
    }

    for (const spark of sparks) {
      moveSpark(spark, delta);
    }

    for (const glow of glows) {
      glow.age += delta;
    }

    const spent = rockets.find(({ vy }) => vy > SPENT);

    if (spent && before - lastGlow >= BURST_REST_MS) {
      rockets = rockets.filter((rocket) => rocket !== spent);
      burst({ x: spent.x, y: spent.y }, spent.color, spent.power);
    }

    sparks = sparks.filter(({ age, life }) => age < life);
    glows = glows.filter(({ age }) => age < 2.6);
  };

  const tick = (now: number) => {
    const delta = Math.min(LONGEST_FRAME, Math.max(0, now - before) / 1000);
    before = now;
    followScroll();
    move(delta);
    paint();
    onGlow?.(glows);

    const busy = sparks.length + rockets.length + glows.length > 0;
    frame = busy ? requestAnimationFrame(tick) : 0;
  };

  const wake = () => {
    if (!(frame || still)) {
      before = performance.now();
      scrolled = window.scrollY;
      frame = requestAnimationFrame(tick);
    }
  };

  resize();
  window.addEventListener("resize", resize, { signal });
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    canvas.remove();
  });

  return {
    /** Sparks that fly out from a point and settle into a number. */
    gather: (homes: readonly Point[], from: Point, size: number) => {
      const color = numberColor();

      const gathered = homes.map((home): Spark => {
        const angle = Math.random() * TURN;
        const speed = still ? 0 : 140 + Math.random() * 520;

        return {
          age: Math.random(),
          color,
          drag: 3,
          home: { ...home },
          life: 60,
          size,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          ...(still ? home : from),
        };
      });

      sparks.push(...gathered);
      wake();

      return gathered;
    },
    glow: (at: Point, power: number) => {
      glows.push({ age: 0, color: GOLD, power, ...at });
      lastGlow = performance.now();
      wake();
    },
    launch: ({ at, from, power }: Flight) => {
      const rise = Math.max(80, from - at.y);
      rockets.push({
        color: anyColor(),
        power,
        vx: (Math.random() - 0.5) * 50,
        vy: -Math.sqrt(2 * ROCKET_GRAVITY * rise),
        x: at.x,
        y: from,
      });
      wake();
    },
    /** Lets go of a number: its sparks blow outwards from the middle. */
    release: (held: readonly Spark[], force: number): Point => {
      const middle = { x: 0, y: 0 };

      for (const { x, y } of held) {
        middle.x += x / held.length;
        middle.y += y / held.length;
      }

      for (const spark of held) {
        const dx = spark.x - middle.x;
        const dy = spark.y - middle.y;
        const far = Math.hypot(dx, dy) || 1;
        const speed = force * (0.5 + Math.random());
        spark.home = null;
        spark.age = 0;
        spark.life = 0.9 + Math.random() * 0.9;
        spark.drag = 1.7;
        spark.vx = (dx / far) * speed;
        spark.vy = (dy / far) * speed - force * 0.2;
      }

      return middle;
    },
    /** One finished picture, with these bursts caught wide open. */
    settle: (bursts: readonly { at: Point; power: number }[]) => {
      const held = sparks;
      sparks = bursts.flatMap(({ at, power }) =>
        burstSparks(at, anyColor(), power)
      );

      for (let i = 0; i < 28; i += 1) {
        for (const spark of sparks) {
          moveSpark(spark, 0.02);
        }
      }

      sparks.push(...held);
      paint();
    },
  };
};

export type Sky = ReturnType<typeof createSky>;
