/**
 * Look 3, Midnight. The headline counts the last seconds of 2026, then
 * rockets go up from behind the first project's picture. By night each burst
 * lights the real letters and pictures in its own colour; by day they are ink
 * fireworks. The sparks hold the shape of 2026, and the 6 blows into a 7.
 */

import {
  after,
  clamp,
  isDark,
  make,
  pixelRatio,
  prefersCalm,
  splitHeadline,
  takeTurns,
} from "./stage";

type Rgb = readonly [number, number, number];

interface Spark {
  age: number;
  color: Rgb;
  drag: number;
  /** Where this spark holds still, when it is part of the year. */
  home: { x: number; y: number } | null;
  life: number;
  size: number;
  vx: number;
  vy: number;
  x: number;
  y: number;
}

interface Rocket {
  color: Rgb;
  top: number;
  vx: number;
  vy: number;
  x: number;
  y: number;
}

interface Flash {
  color: Rgb;
  power: number;
  x: number;
  y: number;
}

const GOLD: Rgb = [255, 201, 112];

const COLORS: readonly Rgb[] = [
  GOLD,
  [255, 122, 84],
  [120, 230, 160],
  [246, 240, 228],
  [130, 170, 255],
];

const INK: readonly Rgb[] = [
  [23, 23, 23],
  [226, 62, 32],
  [0, 128, 82],
  [38, 70, 205],
  [222, 138, 0],
];

const pick = <T>(list: readonly T[], fallback: T) =>
  list[Math.floor(Math.random() * list.length)] ?? fallback;

/** Points spread over the ink of some text, for sparks to hold. */
const pointsIn = (
  text: string,
  size: number,
  gap: number,
  origin: { x: number; y: number }
) => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    return { points: [], width: 0 };
  }

  const font = `640 ${size}px "Inter Variable", Inter, sans-serif`;
  context.font = font;
  const { width } = context.measureText(text);
  canvas.width = Math.ceil(width) + 4;
  canvas.height = Math.ceil(size);
  context.font = font;
  context.fillText(text, 0, size * 0.86);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const points: { x: number; y: number }[] = [];

  for (let y = 0; y < canvas.height; y += gap) {
    for (let x = 0; x < canvas.width; x += gap) {
      const px = Math.round(x + (Math.random() - 0.5) * gap * 0.7);
      const py = Math.round(y + (Math.random() - 0.5) * gap * 0.7);

      if ((data[(py * canvas.width + px) * 4 + 3] ?? 0) > 120) {
        points.push({ x: origin.x + px, y: origin.y + py });
      }
    }
  }

  return { points, width };
};

const makeSprite = () => {
  const sprite = document.createElement("canvas");
  sprite.width = 48;
  sprite.height = 48;

  return sprite;
};

const tint = (sprite: HTMLCanvasElement, color: Rgb, dark: boolean) => {
  const context = sprite.getContext("2d");
  const rgb = color.join(" ");

  if (context) {
    const fill = context.createRadialGradient(24, 24, 0, 24, 24, 24);

    if (dark) {
      fill.addColorStop(0, "#ffffff");
      fill.addColorStop(0.14, `rgb(${rgb} / 95%)`);
      fill.addColorStop(0.4, `rgb(${rgb} / 24%)`);
    } else {
      fill.addColorStop(0, `rgb(${rgb} / 90%)`);
      fill.addColorStop(0.45, `rgb(${rgb} / 46%)`);
    }

    fill.addColorStop(1, `rgb(${rgb} / 0%)`);
    context.fillStyle = fill;
    context.fillRect(0, 0, 48, 48);
  }

  return sprite;
};

export const startMidnight = async (signal: AbortSignal) => {
  const title = document.querySelector<HTMLElement>(".hero h1");
  const hero = document.querySelector<HTMLElement>(".hero");
  const shots = [...document.querySelectorAll<HTMLElement>(".proj-shot")];
  const [shelf] = shots;
  await document.fonts.ready;

  if (signal.aborted || !(title && hero && shelf)) {
    return;
  }

  const headline = splitHeadline(title, signal);

  if (prefersCalm()) {
    headline.say(["Happy", "New Year."]);

    return;
  }

  const root = document.documentElement;
  const canvas = document.createElement("canvas");
  canvas.className = "snow-fall";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const context = canvas.getContext("2d");
  root.classList.add("midnight");

  const lit = shots.slice(0, 3).map((shot) => {
    const light = make("div", "ny-light");
    shot.append(light);

    return light;
  });

  let width = 0;
  let height = 0;

  const resize = () => {
    const ratio = pixelRatio();
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  resize();
  window.addEventListener("resize", resize, { signal });

  const sprites = new Map<string, HTMLCanvasElement>();

  const spriteFor = (color: Rgb) => {
    const key = `${color.join(",")}${isDark()}`;
    let sprite = sprites.get(key);

    if (!sprite) {
      sprite = tint(makeSprite(), color, isDark());
      sprites.set(key, sprite);
    }

    return sprite;
  };

  let sparks: Spark[] = [];
  let rockets: Rocket[] = [];
  let flashes: Flash[] = [];
  const nextColor = () => pick(isDark() ? COLORS : INK, GOLD);

  const burst = (x: number, y: number, color: Rgb, power = 1) => {
    const count = Math.round((width < 760 ? 80 : 130) * power);
    const second = nextColor();

    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const ring = i % 3 === 0 ? 0.55 : 1;
      const speed = (300 + Math.random() * 90) * ring * Math.sqrt(power);
      sparks.push({
        age: 0,
        color: ring < 1 ? second : color,
        drag: 2.1,
        home: null,
        life: 1.2 + Math.random() * 1.1,
        size: 5 + Math.random() * 5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        x,
        y,
      });
    }

    flashes.push({ color, power: 1.1 * Math.sqrt(power), x, y });
  };

  const launch = (x: number, top: number, color = nextColor()) => {
    const from = Math.min(height, shelf.getBoundingClientRect().top + 20);
    const rise = Math.max(80, from - top);
    rockets.push({
      color,
      top,
      vx: (Math.random() - 0.5) * 50,
      vy: -Math.sqrt(2 * 620 * rise),
      x,
      y: from,
    });
  };

  const launchSomewhere = () => {
    if (window.scrollY < height * 0.5) {
      launch(
        width * (0.2 + Math.random() * 0.7),
        height * (0.1 + Math.random() * 0.22)
      );
    }
  };

  /* ---------- the year, held by sparks ---------- */

  /** On wide screens beside the introduction; on phones below the buttons. */
  const yearSpot = () => {
    const box = hero.getBoundingClientRect();
    const wide = width >= 900;
    const words = document.createRange();
    words.selectNodeContents(hero.querySelector(".lede") ?? title);
    const room = box.right - words.getBoundingClientRect().right - 40;
    const { width: unit } = pointsIn("2027", 100, 20, { x: 0, y: 0 });
    const size = ((wide ? room : width * 0.8) / unit) * 100;
    const full = (unit * size) / 100;

    return {
      size,
      x: wide ? box.right - full - 4 : (width - full) / 2,
      y: wide
        ? title.getBoundingClientRect().bottom + 16
        : Math.min(
            height - size - 90,
            shelf.getBoundingClientRect().top - size * 0.72
          ),
    };
  };

  const hold = (
    text: string,
    start: number,
    from: { x: number; y: number }
  ) => {
    const spot = yearSpot();
    const gap = spot.size > 180 ? 7 : 5;

    const { width: lead } = pointsIn("202".slice(0, start), spot.size, 20, {
      x: 0,
      y: 0,
    });

    const { points } = pointsIn(text, spot.size, gap, {
      x: spot.x + (start > 0 ? lead : 0),
      y: spot.y,
    });

    for (const home of points) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 140 + Math.random() * 520;
      sparks.push({
        age: 0,
        color: isDark() ? GOLD : pick(INK, GOLD),
        drag: 3,
        home,
        life: 60,
        size: (isDark() ? 7.5 : 8.5) * (spot.size > 180 ? 1.1 : 0.8),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        x: from.x,
        y: from.y,
      });
    }
  };

  const letGo = (held: Spark[], force: number) => {
    let x = 0;
    let y = 0;

    for (const spark of held) {
      x += spark.x / held.length;
      y += spark.y / held.length;
    }

    for (const spark of held) {
      const dx = spark.x - x;
      const dy = spark.y - y;
      const far = Math.hypot(dx, dy) || 1;
      const speed = force * (0.5 + Math.random());
      spark.home = null;
      spark.age = 0;
      spark.life = 0.9 + Math.random() * 0.9;
      spark.vx = (dx / far) * speed;
      spark.vy = (dy / far) * speed - force * 0.2;
      spark.drag = 1.7;
    }

    return { x, y };
  };

  let last: Spark[] = [];

  const start2026 = () => {
    const spot = yearSpot();
    const from = { x: spot.x + spot.size * 1.1, y: spot.y + spot.size * 0.5 };
    hold("202", 0, from);
    const before = sparks.length;
    hold("6", 3, from);
    last = sparks.slice(before);
  };

  const strikeMidnight = () => {
    const at = letGo(last, 420);
    flashes.push({ color: GOLD, power: 1.5, x: at.x, y: at.y });
    hold("7", 3, at);
    headline.say(["Happy", "New Year."]);

    for (const [i, share] of [
      0.24, 0.8, 0.5, 0.12, 0.66, 0.9, 0.36,
    ].entries()) {
      after(i * 420 + (i > 2 ? 500 : 0), signal, () =>
        launch(width * share, height * (0.1 + Math.random() * 0.2))
      );
    }

    after(5200, signal, () => {
      letGo(
        sparks.filter(({ home }) => home !== null),
        120
      );
      takeTurns(headline, signal, { greeting: 2900, headline: 6500 });
    });

    const now = () => {
      launchSomewhere();
      after(3200 + Math.random() * 3800, signal, now);
    };

    after(8600, signal, now);
  };

  /* ---------- drawing ---------- */

  const light = () => {
    const dark = isDark();

    const strongest = flashes.toSorted((a, b) => b.power - a.power).slice(0, 3);

    const paintInto = (
      element: HTMLElement,
      reach: number,
      strength: number,
      base: string
    ) => {
      const box = element.getBoundingClientRect();

      const layers = strongest.map(
        ({ color, power, x, y }) =>
          `radial-gradient(circle ${reach}px at ${x - box.left}px ${y - box.top}px, rgb(${color.join(" ")} / ${clamp(power * strength)}), rgb(${color.join(" ")} / 0))`
      );

      element.style.backgroundImage = [...layers, base]
        .filter(Boolean)
        .join(",");
    };

    for (const words of [headline.line, headline.greeting]) {
      if (dark) {
        paintInto(
          words,
          620,
          1,
          "linear-gradient(var(--ny-dim), var(--ny-dim))"
        );
      } else {
        words.style.backgroundImage = "";
      }
    }

    for (const element of lit) {
      if (dark) {
        paintInto(element, 760, 0.5, "");
      } else {
        element.style.backgroundImage = "";
      }
    }
  };

  let frame = 0;
  let before = performance.now();
  let clock = 0;
  let scrolled = window.scrollY;

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);

    if (!context) {
      return;
    }

    const delta = Math.min(0.04, Math.max(0, now - before) / 1000);
    before = now;
    clock += delta;
    const dark = isDark();
    const moved = window.scrollY - scrolled;
    scrolled = window.scrollY;
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = dark ? "lighter" : "source-over";
    context.globalAlpha = 1;
    context.lineCap = "round";

    rockets = rockets.filter((rocket) => {
      rocket.vy += 620 * delta;
      rocket.x += rocket.vx * delta;
      rocket.y += rocket.vy * delta - moved;
      context.globalAlpha = 0.9;
      context.strokeStyle = `rgb(${rocket.color.join(" ")})`;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(rocket.x, rocket.y);
      context.lineTo(rocket.x - rocket.vx * 0.06, rocket.y - rocket.vy * 0.06);
      context.stroke();

      if (rocket.vy > -40) {
        burst(rocket.x, rocket.y, rocket.color);

        return false;
      }

      return true;
    });

    sparks = sparks.filter((spark) => {
      spark.age += delta;

      if (spark.home) {
        spark.home.y -= moved;
        const pull = 46;
        spark.vx += (spark.home.x - spark.x) * pull * delta;
        spark.vy += (spark.home.y - spark.y) * pull * delta;
        const calm = Math.exp(-7.5 * delta);
        spark.vx *= calm;
        spark.vy *= calm;
      } else {
        const slow = Math.exp(-spark.drag * delta);
        spark.vx *= slow;
        spark.vy = spark.vy * slow + 150 * delta;
      }

      spark.x += spark.vx * delta;
      spark.y += spark.vy * delta - moved;
      const left = 1 - spark.age / spark.life;

      if (left <= 0) {
        return false;
      }

      const twinkle =
        spark.home && dark
          ? 0.72 +
            0.28 * Math.sin(clock * 9 + spark.home.x * 1.7 + spark.home.y)
          : 1;

      context.globalAlpha = clamp(left * 1.7) * twinkle;

      if (spark.home) {
        context.fillStyle = `rgb(${spark.color.join(" ")})`;
        context.beginPath();
        context.arc(spark.x, spark.y, spark.size * 0.28, 0, Math.PI * 2);
        context.fill();
      } else {
        // A stroke of light, or of ink by day, that shortens as it slows.
        context.strokeStyle = `rgb(${spark.color.join(" ")})`;
        context.lineWidth = Math.max(0.6, spark.size * 0.34 * left);
        context.beginPath();
        context.moveTo(spark.x, spark.y);
        context.lineTo(spark.x - spark.vx * 0.085, spark.y - spark.vy * 0.085);
        context.stroke();
      }

      if (dark) {
        context.globalAlpha *= 0.75;
        context.drawImage(
          spriteFor(spark.color),
          spark.x - spark.size,
          spark.y - spark.size,
          spark.size * 2,
          spark.size * 2
        );
      }

      return true;
    });

    flashes = flashes.filter((flash) => {
      flash.power *= Math.exp(-1.9 * delta);
      flash.y -= moved;

      return flash.power > 0.02;
    });

    // The held year is a light of its own.
    const held = sparks.find(({ home }) => home);

    if (held && dark) {
      const spot = yearSpot();
      flashes.push({
        color: GOLD,
        power: 0.05,
        x: spot.x + spot.size,
        y: spot.y + spot.size / 2,
      });
    }

    light();
  };

  /* ---------- the last three seconds ---------- */

  const time = (text: string) => {
    const part = document.createElement("span");
    part.className = "ny-year";
    part.textContent = text;
    headline.say([part]);
  };

  time("23:59:57");
  after(400, signal, () => headline.show(true));
  after(900, signal, start2026);
  after(1700, signal, () => time("23:59:58"));
  after(2700, signal, () => time("23:59:59"));
  after(3700, signal, strikeMidnight);

  // Anyone can send one up.
  hero.addEventListener(
    "click",
    (event) => {
      if (
        !(event.target instanceof Element && event.target.closest("a, button"))
      ) {
        launch(event.clientX, event.clientY);
      }
    },
    { signal }
  );

  frame = requestAnimationFrame(tick);

  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    root.classList.remove("midnight");
    headline.line.style.backgroundImage = "";

    for (const element of lit) {
      element.remove();
    }
  });
};
