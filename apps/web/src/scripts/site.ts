/**
 * The site's small behaviours, in plain TypeScript: no framework on the
 * pages that don't need one. Everything re-runs on `astro:page-load`, so it
 * survives view transitions, and page listeners are dropped before the next
 * swap.
 */

import Lenis from "lenis";

import "lenis/dist/lenis.css";
import {
  SPOTIFY_POLLING_INTERVAL_PAUSED,
  SPOTIFY_POLLING_INTERVAL_PLAYING,
} from "../lib/constants";
import { msUntilShow, seasonOn } from "../lib/festive";
import type { Season } from "../lib/festive";
import { initPlayers } from "./video-player";

const reduceMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const COPIED_MS = 1800;
const CLOCK_MS = 20_000;
const SWAP_MS = 600;
const ASK_SEND_MS = 220;

let page = new AbortController();

const $ = <T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document
) => root.querySelector<T>(selector);

const $$ = <T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document
) => [...root.querySelectorAll<T>(selector)];

const nextFrame = (run: () => void) =>
  requestAnimationFrame(() => requestAnimationFrame(run));

/** Calls `run` on scroll and resize (once a frame at most) until the page swaps. */
const onScroll = (run: () => void) => {
  let queued = false;

  const tick = () => {
    if (queued) {
      return;
    }

    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      run();
    });
  };

  window.addEventListener("scroll", tick, {
    passive: true,
    signal: page.signal,
  });
  window.addEventListener("resize", tick, { signal: page.signal });
  run();
};

/** The index of the last element whose top has passed `line` (a share of the viewport). */
const passed = (elements: HTMLElement[], line: number) => {
  const y = window.innerHeight * line;
  let index = 0;

  for (const [i, element] of elements.entries()) {
    if (element.getBoundingClientRect().top < y) {
      index = i;
    }
  }

  return index;
};

/** Swaps the text in a clipped box: the old value slides out, the new one in. */
const swapText = (
  box: HTMLElement,
  text: string,
  direction: 1 | -1,
  delay = 0
) => {
  const old = box.querySelector<HTMLElement>("span:last-child");

  if (!old || reduceMotion()) {
    if (old) {
      old.textContent = text;
    }

    return;
  }

  for (const stale of box.querySelectorAll("span.out")) {
    stale.remove();
  }

  old.classList.add("out");
  const next = document.createElement("span");
  next.textContent = text;
  next.style.transform = `translateY(${direction * 100}%)`;
  next.style.opacity = "0";
  next.style.transitionDelay = `${delay}ms`;
  old.style.transitionDelay = `${delay}ms`;
  box.append(next);
  nextFrame(() => {
    next.style.transform = "none";
    next.style.opacity = "1";
    old.style.transform = `translateY(${-direction * 100}%)`;
    old.style.opacity = "0";
  });
  window.setTimeout(() => old.remove(), SWAP_MS + delay);
};

/** Rolls a year one character at a time, left to right, each in its own slot. */
const DIGIT_STAGGER_MS = 40;

const rollDigits = (box: HTMLElement, text: string, direction: 1 | -1) => {
  const chars = [...text];
  const slots = [...box.querySelectorAll<HTMLElement>(":scope > .dg")];

  while (slots.length < chars.length) {
    const slot = document.createElement("span");
    slot.className = "dg";
    slot.append(document.createElement("span"));
    box.append(slot);
    slots.push(slot);
  }

  for (const [i, slot] of slots.entries()) {
    const char = chars[i] ?? "";
    const shown = slot.querySelector("span:last-child")?.textContent ?? "";

    if (shown !== char) {
      swapText(slot, char, direction, i * DIGIT_STAGGER_MS);
    }
  }
};

/* ---------- theme: system -> light -> dark ---------- */

type ThemeMode = "dark" | "light" | "system";

const THEME_CYCLE: readonly ThemeMode[] = ["system", "light", "dark"];

const THEME_LABEL: Record<ThemeMode, string> = {
  dark: "Theme: Dark (click for System)",
  light: "Theme: Light (click for Dark)",
  system: "Theme: System (click for Light)",
};

const readThemeMode = (): ThemeMode => {
  try {
    const saved = localStorage.getItem("andy-theme");

    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // Private mode: fall back to system.
  }

  return "system";
};

const initTheme = () => {
  const buttons = $$<HTMLButtonElement>("[data-theme-toggle]");

  if (buttons.length === 0) {
    return;
  }

  const darkScheme = window.matchMedia("(prefers-color-scheme: dark)");

  const apply = (mode: ThemeMode) => {
    const root = document.documentElement;

    const isDark = mode === "dark" || (mode === "system" && darkScheme.matches);

    root.dataset.themeMode = mode;
    root.classList.toggle("dark", isDark);
    root.classList.toggle("light", !isDark);

    const label = THEME_LABEL[mode];

    for (const button of buttons) {
      button.setAttribute("aria-label", label);
      button.title = label;
    }
  };

  let current = readThemeMode();
  apply(current);

  const cycle = () => {
    const nextIndex = (THEME_CYCLE.indexOf(current) + 1) % THEME_CYCLE.length;
    current = THEME_CYCLE[nextIndex] ?? "system";
    apply(current);

    try {
      localStorage.setItem("andy-theme", current);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
  };

  for (const button of buttons) {
    button.addEventListener("click", cycle, { signal: page.signal });
  }

  darkScheme.addEventListener(
    "change",
    () => {
      if (current === "system") {
        apply("system");
      }
    },
    { signal: page.signal }
  );
};

/* ---------- copy email ---------- */

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);

    return true;
  } catch {
    return false;
  }
};

const initCopy = () => {
  for (const button of $$<HTMLButtonElement>("[data-copy]")) {
    const status = button.nextElementSibling?.matches("[data-copy-status]")
      ? button.nextElementSibling
      : null;

    let timer = 0;

    button.addEventListener(
      "click",
      async () => {
        const text = button.dataset.copy ?? "";

        if (!(await copyText(text))) {
          window.location.href = `mailto:${text}`;

          return;
        }

        window.clearTimeout(timer);
        button.classList.add("done");

        if (status) {
          status.textContent = "Email address copied";
        }

        timer = window.setTimeout(() => {
          button.classList.remove("done");

          if (status) {
            status.textContent = "";
          }
        }, COPIED_MS);
      },
      { signal: page.signal }
    );
  }
};

/* ---------- footer clock: the time in Nigeria ---------- */

const lagosTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

const initClock = () => {
  const years = $$("[data-this-year]");
  const clocks = $$("[data-lagos-clock]");

  if (clocks.length === 0) {
    return;
  }

  const draw = () => {
    const now = new Date();
    const text = lagosTime.format(now);

    for (const clock of clocks) {
      clock.textContent = text;
      clock.setAttribute("datetime", now.toISOString());
    }

    // The pages are built ahead, so a build from last year says last year.
    for (const year of years) {
      year.textContent = String(now.getFullYear());
    }
  };

  draw();
  const timer = window.setInterval(draw, CLOCK_MS);
  page.signal.addEventListener("abort", () => window.clearInterval(timer));
};

/* ---------- Spotify: one quiet line ---------- */

interface NowPlaying {
  albumArtUrl?: string | null;
  artists?: { name?: string }[];
  external_urls?: { spotify?: string };
  isPlaying?: boolean;
  name?: string;
}

const NOW_PLAYING_LOADING_TIMEOUT = 8000;

const initNowPlaying = () => {
  const line = $("[data-now-playing]");

  if (!line) {
    return;
  }

  let timer = 0;
  // Focus and visibility can each start a fetch; an older reply that arrives
  // after a newer one is dropped.
  let asked = 0;
  let answered = 0;
  // This page's signal: a swap cancels the fetch in flight and stops polling.
  const { signal } = page;

  // The skeleton shows only while this script runs, and gives way if the
  // first track never arrives.
  line.dataset.npJs = "";

  const giveUp = window.setTimeout(() => {
    if (line.dataset.state === "loading") {
      line.dataset.state = "off";
    }
  }, NOW_PLAYING_LOADING_TIMEOUT);

  signal.addEventListener("abort", () => window.clearTimeout(giveUp), {
    once: true,
  });

  const schedule = (playing: boolean) => {
    window.clearTimeout(timer);

    if (signal.aborted) {
      return;
    }

    timer = window.setTimeout(
      () => {
        if (document.visibilityState === "visible") {
          void draw();
        }
      },
      playing
        ? SPOTIFY_POLLING_INTERVAL_PLAYING
        : SPOTIFY_POLLING_INTERVAL_PAUSED
    );
  };

  const draw = async () => {
    let playing = false;
    asked += 1;
    const request = asked;

    try {
      const response = await fetch("/api/spotify/now-playing", {
        cache: "no-store",
        signal,
      });

      // SAFETY: our own /api/spotify/now-playing route returns this shape, and every field is checked before it's used.
      const track = (await response.json()) as NowPlaying;

      if (request < answered) {
        return;
      }

      answered = request;

      if (!(response.ok && track.name)) {
        line.dataset.state = "off";
        schedule(false);

        return;
      }

      playing = Boolean(track.isPlaying);

      const arts = $$<HTMLImageElement>("[data-np-art]", line);
      const links = $$<HTMLAnchorElement>("[data-np-link]", line);
      const label = $("[data-np-label]", line);
      const title = $("[data-np-track]", line);
      const artist = $("[data-np-artist]", line);

      for (const art of arts) {
        art.hidden = !track.albumArtUrl;
        art.src = track.albumArtUrl ?? "";
      }

      const url = track.external_urls?.spotify;

      // Local files have no page: don't leave the last song's link behind.
      for (const link of links) {
        if (url?.startsWith("https://open.spotify.com/")) {
          link.href = url;
        } else {
          link.removeAttribute("href");
        }
      }

      if (label) {
        label.textContent = playing ? "Now playing" : "Last played";
      }

      if (title) {
        title.textContent = track.name;
      }

      if (artist) {
        const names = (track.artists ?? []).flatMap((entry) =>
          entry.name ? [entry.name] : []
        );

        artist.textContent = names.join(", ") || "someone";
      }

      line.toggleAttribute("data-playing", playing);
      line.classList.add("in");
      requestAnimationFrame(() => {
        delete line.dataset.state;
      });
    } catch {
      if (signal.aborted || request < answered) {
        return;
      }

      answered = request;
      line.dataset.state = "off";
    }

    schedule(playing);
  };

  void draw();

  const onVisible = () => {
    if (document.visibilityState === "visible") {
      void draw();
    }
  };

  document.addEventListener("visibilitychange", onVisible, { signal });
  window.addEventListener("focus", onVisible, { signal });
  signal.addEventListener("abort", () => window.clearTimeout(timer));
};

/* ---------- a rail of buttons that follows the scroll (About, case studies) ---------- */

const initRails = () => {
  for (const rail of $$("[data-rail]")) {
    const targets = $$(rail.dataset.rail ?? "");
    const buttons = $$<HTMLButtonElement>(".rail-btn", rail);
    const weeks = $$("[data-weeks] > div");
    const year = $("[data-year-num]", rail);
    let current = -1;

    if (targets.length === 0) {
      continue;
    }

    for (const [i, button] of buttons.entries()) {
      button.addEventListener(
        "click",
        () =>
          targets[i]?.scrollIntoView({
            behavior: reduceMotion() ? "auto" : "smooth",
            block: "center",
          }),
        { signal: page.signal }
      );
    }

    const set = (index: number) => {
      if (index === current) {
        return;
      }

      const direction = index > current ? 1 : -1;
      current = index;

      for (const [i, button] of buttons.entries()) {
        button.classList.toggle("on", i === index);
        button.setAttribute("aria-current", i === index ? "step" : "false");
      }

      for (const [i, week] of weeks.entries()) {
        week.classList.toggle("on", i <= index);
      }

      const label = targets[index]?.dataset.year;

      if (year && label) {
        rollDigits(year, label, direction);
      }
    };

    onScroll(() =>
      set(passed(targets, rail.dataset.line ? Number(rail.dataset.line) : 0.45))
    );
  }
};

/* ---------- galleries: click next/prev, pick a thumbnail, or use arrow keys ---------- */

const initGallery = (viewer: HTMLElement) => {
  const slides = $$<HTMLElement>("[data-gal-slide]", viewer);
  const thumbs = $$<HTMLButtonElement>("[data-gal-pick]", viewer);
  const caption = $("[data-gal-cap]", viewer);
  const counter = $("[data-gal-count]", viewer);

  if (slides.length <= 1) {
    return;
  }

  let current = 0;

  const show = (nextIndex: number) => {
    const total = slides.length;
    const index = ((nextIndex % total) + total) % total;
    current = index;

    // A class, not `hidden`: phones show every slide in the swipe strip.
    for (const [i, slide] of slides.entries()) {
      slide.classList.toggle("on", i === index);
    }

    for (const [i, thumb] of thumbs.entries()) {
      const active = i === index;
      thumb.classList.toggle("on", active);
      thumb.setAttribute("aria-current", active ? "step" : "false");
    }

    const activeCaption =
      slides[index]?.querySelector("figcaption")?.textContent ?? "";

    if (caption) {
      caption.textContent = activeCaption;
    }

    if (counter) {
      counter.textContent = `${index + 1} / ${total}`;
    }
  };

  const stepBy = (delta: number) => show(current + delta);

  for (const button of $$<HTMLButtonElement>("[data-gal-step]", viewer)) {
    const delta = Number(button.dataset.galStep);
    button.addEventListener(
      "click",
      (event) => {
        event.stopPropagation();
        stepBy(delta);
      },
      { signal: page.signal }
    );
  }

  for (const thumb of thumbs) {
    const targetIndex = Number(thumb.dataset.galPick);
    thumb.addEventListener("click", () => show(targetIndex), {
      signal: page.signal,
    });
  }

  // Phones swipe the strip; the caption and count follow the picture in view.
  const stage = $("[data-gal-stage]", viewer);

  if (stage) {
    let queued = false;

    stage.addEventListener(
      "scroll",
      () => {
        if (queued) {
          return;
        }

        queued = true;
        requestAnimationFrame(() => {
          queued = false;

          const step = slides[1]
            ? slides[1].offsetLeft - (slides[0]?.offsetLeft ?? 0)
            : 1;

          const index = Math.round(stage.scrollLeft / Math.max(1, step));

          if (index !== current) {
            show(index);
          }
        });
      },
      { passive: true, signal: page.signal }
    );
  }

  viewer.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        stepBy(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepBy(-1);
      }
    },
    { signal: page.signal }
  );
};

const initGalleries = () => {
  for (const viewer of $$("[data-gallery]")) {
    initGallery(viewer);
  }
};

/* ---------- click to zoom: pictures in blog posts and case studies ---------- */

const SWIPE_PX = 40;

/** Pictures inside the writing and the galleries. Header pictures stay put. */
const ZOOMABLE = ".prose img, .gal-stage .fig > img, .cs-fig .fig > img";

/** A picture's caption: its figure's, or the italic line right under it in a post. */
const captionFor = (image: HTMLImageElement) => {
  const figure = image.closest("figure")?.querySelector("figcaption");

  if (figure) {
    return figure.textContent ?? "";
  }

  const next = image.closest("p")?.nextElementSibling;

  return next?.matches("p:has(> em:only-child)")
    ? (next.textContent ?? "")
    : "";
};

const initZoom = () => {
  const view = $<HTMLDialogElement>("[data-zoom]");
  const big = $<HTMLImageElement>("[data-zoom-img]");
  const caption = $("[data-zoom-cap]");
  const closer = $<HTMLButtonElement>("[data-zoom-close]");

  if (!(view && big && caption && closer)) {
    return;
  }

  const { signal } = page;

  const steppers = $$<HTMLButtonElement>("[data-zoom-step]", view);
  let group: HTMLImageElement[] = [];
  let at = 0;

  const fill = (image: HTMLImageElement) => {
    big.src = image.currentSrc || image.src;
    big.alt = image.alt;
    caption.textContent = captionFor(image);
  };

  /** Back and forward through the gallery the picture came from. */
  const step = (delta: number) => {
    if (group.length <= 1) {
      return;
    }

    at = (at + delta + group.length) % group.length;
    const image = group[at];

    if (image) {
      fill(image);
    }
  };

  const open = (image: HTMLImageElement) => {
    const gallery = image.closest("[data-gallery]");
    const zoomRoot = gallery ? null : image.closest("[data-zoom-group]");

    if (gallery) {
      group = $$<HTMLImageElement>("[data-gal-slide] .fig > img", gallery);
    } else if (zoomRoot) {
      group = $$<HTMLImageElement>(".cs-fig .fig > img", zoomRoot);
    } else {
      group = [image];
    }

    at = Math.max(0, group.indexOf(image));

    for (const button of steppers) {
      button.hidden = group.length <= 1;
    }

    fill(image);
    view.showModal();
    lenis?.stop();
    document.body.style.overflow = "hidden";
  };

  for (const button of steppers) {
    const delta = Number(button.dataset.zoomStep);
    button.addEventListener(
      "click",
      (event) => {
        event.stopPropagation();
        step(delta);
      },
      { signal }
    );
  }

  view.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "ArrowRight") {
        step(1);
      } else if (event.key === "ArrowLeft") {
        step(-1);
      }
    },
    { signal }
  );

  // A sideways swipe on the open picture moves through the gallery too.
  let touchX: number | null = null;
  let swiped = false;

  view.addEventListener(
    "touchstart",
    (event) => {
      touchX = event.touches[0]?.clientX ?? null;
      swiped = false;
    },
    { passive: true, signal }
  );
  view.addEventListener(
    "touchend",
    (event) => {
      const endX = event.changedTouches[0]?.clientX;

      if (touchX !== null && endX !== undefined && group.length > 1) {
        const dx = endX - touchX;

        if (Math.abs(dx) > SWIPE_PX) {
          swiped = true;
          step(dx < 0 ? 1 : -1);
        }
      }

      touchX = null;
    },
    { passive: true, signal }
  );

  for (const image of $$<HTMLImageElement>(ZOOMABLE)) {
    image.classList.add("zoomable");
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.setAttribute("aria-haspopup", "dialog");
    image.addEventListener("click", () => open(image), { signal });
    image.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open(image);
        }
      },
      { signal }
    );
  }

  // Anywhere outside the buttons closes it: the picture, its caption, the dim.
  view.addEventListener(
    "click",
    () => {
      if (swiped) {
        swiped = false;

        return;
      }

      view.close();
    },
    { signal }
  );

  view.addEventListener(
    "close",
    () => {
      lenis?.start();
      document.body.style.overflow = "";
      big.removeAttribute("src");
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    if (view.open) {
      view.close();
    }
  });
};

/* ---------- looping clips: play only on screen, never with reduced motion ---------- */

const initClips = () => {
  const clips = $$<HTMLVideoElement>("video[data-autoplay]");

  if (clips.length === 0) {
    return;
  }

  if (reduceMotion()) {
    for (const clip of clips) {
      clip.removeAttribute("autoplay");
      clip.pause();
      clip.controls = true;
    }

    return;
  }

  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const clip = entry.target;

      if (!(clip instanceof HTMLVideoElement)) {
        continue;
      }

      if (entry.isIntersecting) {
        void clip.play().catch(() => {
          clip.controls = true;
        });
      } else {
        clip.pause();
      }
    }
  });

  for (const clip of clips) {
    watcher.observe(clip);
  }

  page.signal.addEventListener("abort", () => watcher.disconnect());
};

/* ---------- Ask pill ---------- */

/** The phone menu or a zoomed picture is open over the page. */
const pageCovered = () =>
  $("[data-menu]")?.hidden === false || $("[data-zoom][open]") !== null;

const initAsk = () => {
  const ask = $("[data-ask]");

  if (!ask) {
    return;
  }

  const opener = $<HTMLButtonElement>("[data-ask-open]", ask);
  const form = $<HTMLFormElement>("[data-ask-form]", ask);
  const field = $<HTMLTextAreaElement>("textarea", ask);
  const send = $<HTMLButtonElement>(".ask-send", ask);
  const suggestions = $$<HTMLButtonElement>(".sugg button", ask);

  if (!(opener && form && field && send)) {
    return;
  }

  let focusTimer = 0;
  let sendTimer = 0;

  const open = () => {
    window.clearTimeout(focusTimer);
    ask.classList.add("open");
    opener.setAttribute("aria-expanded", "true");
    focusTimer = window.setTimeout(() => field.focus(), 180);
  };

  const close = (refocus = false) => {
    window.clearTimeout(focusTimer);
    window.clearTimeout(sendTimer);
    ask.classList.remove("open", "sending");
    opener.setAttribute("aria-expanded", "false");

    if (refocus) {
      opener.focus();
    }
  };

  const sync = () => {
    send.disabled = field.value.trim().length === 0;
  };

  const { signal } = page;
  opener.addEventListener("click", open, { signal });
  $("[data-ask-close]", ask)?.addEventListener("click", () => close(true), {
    signal,
  });
  field.addEventListener("input", sync, { signal });
  field.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();

        if (field.value.trim()) {
          form.requestSubmit();
        }
      }
    },
    { signal }
  );

  for (const suggestion of suggestions) {
    suggestion.addEventListener(
      "click",
      () => {
        field.value = suggestion.textContent ?? "";
        sync();
        field.focus();
      },
      { signal }
    );
  }

  form.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      const question = field.value.trim();

      if (!question) {
        return;
      }

      ask.classList.add("sending");
      window.clearTimeout(sendTimer);
      sendTimer = window.setTimeout(
        () => {
          window.location.assign(`/ai?q=${encodeURIComponent(question)}`);
        },
        reduceMotion() ? 0 : ASK_SEND_MS
      );
    },
    { signal }
  );

  document.addEventListener(
    "keydown",
    (event) => {
      const target = event.target instanceof HTMLElement ? event.target : null;

      const typing =
        target?.isContentEditable ||
        ["INPUT", "SELECT", "TEXTAREA"].includes(target?.tagName ?? "");

      if (
        event.key === "/" &&
        !typing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !pageCovered()
      ) {
        event.preventDefault();
        open();
      }

      if (event.key === "Escape" && ask.classList.contains("open")) {
        close(true);
      }
    },
    { signal }
  );

  document.addEventListener(
    "click",
    (event) => {
      if (
        ask.classList.contains("open") &&
        event.target instanceof Node &&
        !ask.contains(event.target)
      ) {
        close();
      }
    },
    { signal }
  );

  // Questions typed out, one after another: in the stretched pill while it's
  // hovered or focused, and as the open box's placeholder until you type.
  const lines = parseLines(ask.dataset.askLines);
  const typed = $("[data-ask-typed]", ask);
  const { placeholder } = field;

  if (lines.length === 0) {
    return;
  }

  const pillTyper = typer(lines, (text) => {
    if (typed) {
      typed.textContent = text;
    }
  });

  const boxTyper = typer(lines, (text) => {
    field.placeholder = text;
  });

  const startBox = () => {
    if (!field.value) {
      boxTyper.start();
    }
  };

  const stopBox = () => {
    boxTyper.stop();
    field.placeholder = placeholder;
  };

  opener.addEventListener("pointerenter", pillTyper.start, { signal });
  opener.addEventListener("pointerleave", pillTyper.stop, { signal });
  opener.addEventListener(
    "focus",
    () => {
      if (opener.matches(":focus-visible")) {
        pillTyper.start();
      }
    },
    { signal }
  );
  opener.addEventListener("blur", pillTyper.stop, { signal });
  opener.addEventListener(
    "click",
    () => {
      pillTyper.stop();
      startBox();
    },
    { signal }
  );
  field.addEventListener("focus", startBox, { signal });
  field.addEventListener(
    "input",
    () => (field.value ? stopBox() : startBox()),
    { signal }
  );
  $("[data-ask-close]", ask)?.addEventListener("click", stopBox, { signal });
  ask.addEventListener(
    "transitionend",
    () => {
      if (!ask.classList.contains("open")) {
        stopBox();
      }
    },
    { signal }
  );
  signal.addEventListener("abort", () => {
    pillTyper.stop();
    stopBox();
  });
};

/** The pill's list of questions, from its data attribute. */
const parseLines = (raw?: string): string[] => {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");

    return Array.isArray(value) ? value.map(String) : [];
  } catch {
    return [];
  }
};

const ASK_TYPE_MS = 42;
const ASK_DELETE_MS = 18;
const ASK_HOLD_MS = 1600;
const ASK_NEXT_MS = 280;

/** With reduced motion, whole questions swap at this pace instead. */
const ASK_SWAP_MS = 2600;

/**
 * Types each line out a letter at a time, holds it, deletes it and moves to
 * the next, round and round, like a prompt bar's placeholder. `stop` clears
 * the text so the next start begins on a fresh line.
 */
const typer = (lines: string[], write: (text: string) => void) => {
  let timer = 0;
  let line = 0;
  let shown = 0;
  let deleting = false;
  let running = false;

  const tick = () => {
    const text = lines[line] ?? "";

    if (reduceMotion()) {
      write(text);
      line = (line + 1) % lines.length;
      timer = window.setTimeout(tick, ASK_SWAP_MS);

      return;
    }

    if (deleting) {
      shown -= 1;
      write(text.slice(0, shown));

      if (shown <= 0) {
        deleting = false;
        line = (line + 1) % lines.length;
        timer = window.setTimeout(tick, ASK_NEXT_MS);
      } else {
        timer = window.setTimeout(tick, ASK_DELETE_MS);
      }

      return;
    }

    shown += 1;
    write(text.slice(0, shown));

    if (shown >= text.length) {
      deleting = true;
      timer = window.setTimeout(tick, ASK_HOLD_MS);
    } else {
      // A little unevenness reads as typing rather than a ticker.
      timer = window.setTimeout(tick, ASK_TYPE_MS + Math.random() * 40);
    }
  };

  return {
    start: () => {
      if (running) {
        return;
      }

      running = true;
      tick();
    },
    stop: () => {
      running = false;
      window.clearTimeout(timer);
      shown = 0;
      deleting = false;
      write("");
    },
  };
};

/* ---------- smooth scroll: Lenis, tuned as on the old site ---------- */

const SCROLL_DURATION = 1.2;
let lenis: Lenis | null = null;
let lenisFrame = 0;

const scrollTick = (time: number) => {
  lenis?.raf(time);
  lenisFrame = requestAnimationFrame(scrollTick);
};

const stopSmoothScroll = () => {
  cancelAnimationFrame(lenisFrame);
  lenis?.destroy();
  lenis = null;
};

/** The AI page scrolls its own conversation, so it keeps native scrolling. */
const initSmoothScroll = () => {
  const wanted = !reduceMotion() && !location.pathname.startsWith("/ai");

  if (!wanted) {
    stopSmoothScroll();

    return;
  }

  if (lenis) {
    // The switch moved the window (to the top, or back where you were):
    // start the smooth scroll from there, not from the last page's target.
    lenis.resize();
    lenis.scrollTo(window.scrollY, { force: true, immediate: true });
    lenis.start();

    return;
  }

  lenis = new Lenis({
    duration: SCROLL_DURATION,
    easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
    smoothWheel: true,
    touchMultiplier: 1.6,
  });
  lenisFrame = requestAnimationFrame(scrollTick);
};

/* ---------- scroll reveals: things rise in as they arrive ---------- */

/** What rises in. Pages keep their markup; the list lives here. */
const REVEAL = [
  ".hero > *",
  ".head",
  ".pr",
  ".lists > *",
  ".says",
  ".belief",
  ".chapter",
  ".arow",
  ".cs-head > *",
  ".cs-why",
  ".step",
  ".gal-viewer",
  ".cs-next",
  ".prow",
  ".post-fig",
  ".proj-grid > li",
  ".site-foot .cta > *",
].join(",");

/**
 * What comes in as the page opens instead of waiting for a scroll: anything
 * that starts on the first screen, however little of it shows, and the first
 * project picture even when it sits just below.
 */
const opensWithPage = (item: HTMLElement) =>
  item.matches(".proj-grid > li:first-child") ||
  item.getBoundingClientRect().top < window.innerHeight;

const initReveal = () => {
  const items = $$(REVEAL);

  if (!document.documentElement.classList.contains("motion")) {
    for (const item of items) {
      item.classList.add("in");
    }

    return;
  }

  const watcher = new IntersectionObserver(
    (entries) => {
      const arriving = entries.filter((entry) => entry.isIntersecting);

      for (const entry of arriving) {
        entry.target.classList.add("in");
        watcher.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.1 }
  );

  // Measure everything before changing anything, so layout is read once.
  const opening = new Set(items.filter(opensWithPage));

  for (const item of items) {
    if (opening.has(item)) {
      item.classList.add("in");
    } else {
      watcher.observe(item);
    }
  }

  page.signal.addEventListener("abort", () => watcher.disconnect());
};

/* ---------- phone menu: the full-screen one from the old site ---------- */

const MENU_MS = 200;

/** Tab and Shift+Tab wrap around inside `box` instead of leaving it. */
const keepFocusIn = (box: HTMLElement, event: KeyboardEvent) => {
  const stops = $$<HTMLElement>("a[href], button:not([disabled])", box);
  const [first] = stops;
  const last = stops.at(-1);

  if (!(first && last)) {
    return;
  }

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
};

/* ---------- case study bar: steps aside at the page's own end links ---------- */

const initCaseBar = () => {
  const bar = $(".cs-bar");
  const ends = $$(".cs-live, .cs-next, .site-foot");

  if (!(bar && ends.length > 0)) {
    return;
  }

  const showing = new Set<Element>();

  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        showing.add(entry.target);
      } else {
        showing.delete(entry.target);
      }
    }

    bar.toggleAttribute("data-hidden", showing.size > 0);
  });

  for (const end of ends) {
    watcher.observe(end);
  }

  page.signal.addEventListener("abort", () => watcher.disconnect());
};

const initMenu = () => {
  const menu = $("[data-menu]");
  const opener = $<HTMLButtonElement>("[data-menu-open]");
  const closer = $<HTMLButtonElement>("[data-menu-close]");

  if (!(menu && opener && closer)) {
    return;
  }

  const { signal } = page;
  let timer = 0;

  const open = () => {
    window.clearTimeout(timer);
    menu.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    lenis?.stop();
    nextFrame(() => {
      if (opener.getAttribute("aria-expanded") === "true") {
        menu.classList.add("open");
      }
    });
    closer.focus();
  };

  const close = () => {
    menu.classList.remove("open");
    opener.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    lenis?.start();
    timer = window.setTimeout(
      () => {
        menu.hidden = true;
      },
      reduceMotion() ? 0 : MENU_MS
    );
  };

  opener.addEventListener("click", open, { signal });
  closer.addEventListener(
    "click",
    () => {
      close();
      opener.focus();
    },
    { signal }
  );

  for (const link of $$("a", menu)) {
    link.addEventListener("click", close, { signal });
  }

  document.addEventListener(
    "keydown",
    (event) => {
      if (menu.hidden) {
        return;
      }

      if (event.key === "Escape") {
        close();
        opener.focus();
      } else if (event.key === "Tab") {
        keepFocusIn(menu, event);
      }
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    window.clearTimeout(timer);
    document.body.style.overflow = "";
    lenis?.start();
  });
};

/* ---------- what the site wears: snow in December, then 2027 ---------- */

/** The look someone asked to see with ?snow or ?2027, kept between pages. */
let askedFor: Season | null = null;

/** The countdown to 2027 plays once per visit, not on every return home. */
let countedDown = false;

/** Loaded only in season. Add ?snow or ?2027 to the address to see it any time. */
const initFestive = async () => {
  const season = new AbortController();
  const { signal } = season;
  page.signal.addEventListener("abort", () => season.abort());

  const asked = new URLSearchParams(location.search);

  if (asked.has("2027")) {
    askedFor = "new-year";
  } else if (asked.has("snow")) {
    askedFor = "snow";
  }

  const wearing = askedFor ?? seasonOn(new Date());
  const home = location.pathname === "/";

  // Open at midnight on 31 December: the snow stops and the countdown is live.
  const left = askedFor ? null : msUntilShow(new Date());

  if (left !== null) {
    const timer = window.setTimeout(() => {
      season.abort();
      void initFestive();
    }, left);

    signal.addEventListener("abort", () => window.clearTimeout(timer));
  }

  try {
    if (wearing === "snow" && home) {
      const { startFestive } = await import("./festive");

      if (!signal.aborted) {
        await startFestive(signal);
      }
    }

    // The AI page is a full-screen tool: nothing over it.
    if (wearing === "new-year" && !/^\/ai(?:\/|$)/u.test(location.pathname)) {
      const { startNewYear } = await import("./new-year");

      if (!signal.aborted) {
        document.documentElement.dataset.season = wearing;
        const countdown = home && !countedDown;
        countedDown ||= home;
        await startNewYear(signal, countdown);
      }
    }
  } catch {
    // Offline or a stale deploy: the page is complete without it.
  }
};

/* ---------- wiring ---------- */

const init = () => {
  page.abort();
  page = new AbortController();
  initSmoothScroll();
  initReveal();
  initMenu();
  initCaseBar();
  initTheme();
  initCopy();
  initClock();
  initNowPlaying();
  initRails();
  initGalleries();
  initZoom();
  initClips();
  initPlayers(page.signal);
  initAsk();
  void initFestive();
};

document.addEventListener("astro:page-load", init);

document.addEventListener("astro:before-swap", (event) => {
  page.abort();

  // Keeps the header's fireworks button in place between pages.
  const { season } = document.documentElement.dataset;

  if (season) {
    event.newDocument.documentElement.dataset.season = season;
  }
});

/** How the current switch started: a link ("push"), or Back/Forward ("traverse"). */
let navigationType = "push";

// A wheel or trackpad flick keeps Lenis gliding for about a second. Stop it
// the moment a link is followed, or it drags the new page down after the
// switch has put it at the top.
document.addEventListener("astro:before-preparation", (event) => {
  ({ navigationType } = event);
  lenis?.stop();
});

// If the quick switch fails, the browser loads the new page itself, and Back
// can bring this one out of its cache exactly as it was left: with the smooth
// scroll stopped above and no page-load event to start it again.
window.addEventListener("pageshow", (event) => {
  if (event.persisted && !pageCovered()) {
    lenis?.start();
  }
});

// The switch captures the new page right after the swap, before init runs.
// Show what's already on screen then, so the page fades in whole instead of
// arriving empty and filling in afterwards. It came in with the switch, so
// it doesn't rise a second time.
document.addEventListener("astro:after-swap", () => {
  // A new page (not Back or Forward, and no #section) always opens at the
  // top, so the case study's heading and picture are the first thing seen.
  if (navigationType !== "traverse" && !location.hash) {
    window.scrollTo({ behavior: "instant", left: 0, top: 0 });
  }

  for (const item of $$(REVEAL)) {
    if (item.getBoundingClientRect().top < window.innerHeight) {
      item.style.animation = "none";
      item.classList.add("in");
    }
  }
});
