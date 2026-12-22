/*
 * The case study video player (components/site/media-slot.astro).
 *
 * - The still underneath stays until the first frame is ready, then the video
 *   fades in, so a slow or missing clip never shows an empty box.
 * - Clips play muted while on screen and pause off screen, unless the
 *   visitor paused one or asked for reduced motion.
 * - Controls show on hover, focus or while paused, and tuck away after a
 *   moment of stillness while playing.
 * - Keyboard: Space or K plays and pauses, the arrows step 5 seconds, F goes
 *   full screen. The seek bar is a slider for screen readers.
 *
 * State lives in data attributes on the player; the CSS does the rest.
 * `data-held` means it waits for a press: paused by the visitor, autoplay
 * blocked, or reduced motion. Only then does the big play button show.
 */

const IDLE_MS = 1800;
const SPIN_DELAY_MS = 300;
const STEP_S = 5;
const IN_VIEW = 0.35;

const reduceMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clock = (seconds: number) => {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(total / 60);
  const rest = String(total % 60).padStart(2, "0");

  return `${minutes}:${rest}`;
};

declare global {
  interface HTMLVideoElement {
    /** iPhone Safari's own full screen, for the video element only. */
    webkitEnterFullscreen?: () => void;
    /** True while that full screen is open. */
    webkitDisplayingFullscreen?: boolean;
  }
}

/** iPhone Safari lets only the video element itself go full screen. */
const videoFullScreen = (video: HTMLVideoElement) => {
  video.webkitEnterFullscreen?.();
};

const flag = (root: HTMLElement, name: string, on: boolean) => {
  root.toggleAttribute(`data-${name}`, on);
};

interface Parts {
  fs: HTMLButtonElement | null;
  playButtons: HTMLButtonElement[];
  root: HTMLElement;
  track: HTMLElement | null;
  video: HTMLVideoElement;
}

const findParts = (root: HTMLElement): Parts | null => {
  const video = root.querySelector<HTMLVideoElement>("[data-vp-video]");

  if (!video) {
    return null;
  }

  return {
    fs: root.querySelector<HTMLButtonElement>("[data-vp-fs]"),
    playButtons: [
      ...root.querySelectorAll<HTMLButtonElement>("[data-vp-toggle]"),
    ],
    root,
    track: root.querySelector<HTMLElement>("[data-vp-track]"),
    video,
  };
};

/** Paints progress and buffer. Cheap enough to run every frame. */
const paint = ({ root, track, video }: Parts) => {
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const at = video.currentTime;
  const progress = duration > 0 ? at / duration : 0;
  let buffered = 0;

  if (duration > 0 && video.buffered.length > 0) {
    buffered = video.buffered.end(video.buffered.length - 1) / duration;
  }

  root.style.setProperty("--vp-p", progress.toFixed(4));
  root.style.setProperty("--vp-b", Math.min(1, buffered).toFixed(4));

  if (track) {
    track.setAttribute("aria-valuemax", String(Math.round(duration)));
    track.setAttribute("aria-valuenow", String(Math.round(at)));
    track.setAttribute("aria-valuetext", `${clock(at)} of ${clock(duration)}`);
  }
};

const initPlayer = (parts: Parts, signal: AbortSignal) => {
  const { fs, playButtons, root, track, video } = parts;

  const playButton = playButtons.find((button) =>
    button.classList.contains("vp-play")
  );

  const on = { signal };
  let idleTimer = 0;
  let spinTimer = 0;
  let frame = 0;
  let pausedByVisitor = false;
  let inView = false;
  let scrubbing = false;

  const loop = () => {
    paint(parts);
    frame = video.paused ? 0 : requestAnimationFrame(loop);
  };

  const wake = () => {
    flag(root, "idle", false);
    window.clearTimeout(idleTimer);

    if (!video.paused) {
      idleTimer = window.setTimeout(() => flag(root, "idle", true), IDLE_MS);
    }
  };

  const play = async () => {
    try {
      await video.play();
    } catch (error) {
      root.dataset.state = "paused";

      // Only a blocked autoplay waits for a press; a clip that can't load
      // just keeps its still (see `fail`).
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        flag(root, "held", true);
      }
    }
  };

  const toggle = () => {
    if (video.paused) {
      pausedByVisitor = false;
      void play();
    } else {
      pausedByVisitor = true;
      flag(root, "held", true);
      video.pause();
    }

    wake();
  };

  const seekBy = (delta: number) => {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    video.currentTime = Math.min(
      duration,
      Math.max(0, video.currentTime + delta)
    );
    paint(parts);
    wake();
  };

  const fullScreen = () => {
    const doc = document;

    if (doc.fullscreenElement) {
      void doc.exitFullscreen();

      return;
    }

    if (document.fullscreenEnabled) {
      root.requestFullscreen().catch(() => videoFullScreen(video));
    } else {
      videoFullScreen(video);
    }
  };

  // Video events drive every state.
  video.addEventListener(
    "loadeddata",
    () => {
      flag(root, "ready", true);
      paint(parts);
    },
    on
  );
  video.addEventListener("progress", () => paint(parts), on);
  video.addEventListener("durationchange", () => paint(parts), on);
  video.addEventListener(
    "play",
    () => {
      root.dataset.state = "playing";
      playButton?.setAttribute("aria-label", "Pause");
      flag(root, "held", false);

      if (video.webkitDisplayingFullscreen) {
        pausedByVisitor = false;
      }

      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
      wake();
    },
    on
  );
  video.addEventListener(
    "pause",
    () => {
      root.dataset.state = "paused";
      playButton?.setAttribute("aria-label", "Play");

      // Only the visitor can pause it in the iPhone's own full screen, whose
      // buttons don't go through `toggle`.
      if (video.webkitDisplayingFullscreen) {
        pausedByVisitor = true;
        flag(root, "held", true);
      }

      flag(root, "idle", false);
      paint(parts);
    },
    on
  );
  video.addEventListener(
    "waiting",
    () => {
      window.clearTimeout(spinTimer);
      spinTimer = window.setTimeout(
        () => flag(root, "loading", true),
        SPIN_DELAY_MS
      );
    },
    on
  );

  const settle = () => {
    window.clearTimeout(spinTimer);
    flag(root, "loading", false);
  };

  for (const done of ["playing", "canplay", "pause"]) {
    video.addEventListener(done, settle, on);
  }

  // "play" fires on request; "playing" only once frames actually move.
  video.addEventListener("playing", () => flag(root, "started", true), on);

  // A clip that can't load leaves the still and drops the controls, which
  // also leave the tab order since they're only faded out.
  const fail = () => {
    flag(root, "error", true);
    flag(root, "loading", false);
    root.tabIndex = -1;

    for (const control of root.querySelectorAll<HTMLElement>(
      ".vp-bar, .vp-big"
    )) {
      control.inert = true;
    }
  };

  video.addEventListener("error", fail, on);
  video
    .querySelector("source:last-of-type")
    ?.addEventListener("error", fail, on);

  // Every source may already have failed before this script ran, and this
  // state also shows while the browser is still choosing a source. Either
  // way, start the choice again now that the listeners are on: a clip that
  // works loads, one that doesn't fires the errors above.
  if (video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
    video.load();
  }

  // Controls.
  for (const button of playButtons) {
    button.addEventListener("click", toggle, on);
  }

  video.addEventListener("click", toggle, on);
  fs?.addEventListener("click", fullScreen, on);
  document.addEventListener(
    "fullscreenchange",
    () => {
      const full = document.fullscreenElement === root;
      flag(root, "fs", full);
      fs?.setAttribute("aria-label", full ? "Exit full screen" : "Full screen");
    },
    on
  );

  root.addEventListener("pointermove", wake, on);
  root.addEventListener("focusin", wake, on);
  root.addEventListener(
    "keydown",
    (event) => {
      // Leave browser shortcuts such as Alt+Arrow and Ctrl+F alone.
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === " " || key === "k") {
        // A focused button already answers Space with its own click.
        if (event.target instanceof HTMLButtonElement && key === " ") {
          return;
        }

        event.preventDefault();
        toggle();
      } else if (key === "arrowright" || key === "arrowleft") {
        event.preventDefault();
        seekBy(key === "arrowright" ? STEP_S : -STEP_S);
      } else if (key === "f") {
        event.preventDefault();
        fullScreen();
      }
    },
    on
  );

  // Scrubbing: drag anywhere on the bar.
  if (track) {
    let resume = false;
    /** The finger or mouse on the bar; any other one is ignored. */
    let pointer = -1;

    const seekTo = (clientX: number) => {
      const box = track.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - box.left) / box.width));

      if (Number.isFinite(video.duration)) {
        video.currentTime = ratio * video.duration;
        paint(parts);
      }
    };

    track.addEventListener(
      "pointerdown",
      (event) => {
        if (scrubbing) {
          return;
        }

        track.setPointerCapture(event.pointerId);
        pointer = event.pointerId;
        scrubbing = true;
        flag(root, "scrubbing", true);
        resume = !video.paused;
        video.pause();
        seekTo(event.clientX);
      },
      on
    );
    track.addEventListener(
      "pointermove",
      (event) => {
        if (scrubbing && event.pointerId === pointer) {
          seekTo(event.clientX);
        }
      },
      on
    );

    const release = (event: PointerEvent) => {
      if (!scrubbing || event.pointerId !== pointer) {
        return;
      }

      scrubbing = false;
      flag(root, "scrubbing", false);

      // Scrolled away meanwhile: it plays again when it's back on screen.
      if (resume && inView) {
        void play();
      }
    };

    track.addEventListener("pointerup", release, on);
    track.addEventListener("pointercancel", release, on);
  }

  // Play on screen, pause off it; never on its own with reduced motion.
  const watcher = new IntersectionObserver(
    ([entry]) => {
      inView = Boolean(entry?.isIntersecting);

      if (!inView) {
        video.pause();
      } else if (!(pausedByVisitor || scrubbing || reduceMotion())) {
        void play();
      }
    },
    { threshold: IN_VIEW }
  );

  watcher.observe(root);

  signal.addEventListener("abort", () => {
    watcher.disconnect();
    cancelAnimationFrame(frame);
    window.clearTimeout(idleTimer);
    window.clearTimeout(spinTimer);
  });

  // With reduced motion nothing plays by itself, so offer the play button.
  if (reduceMotion()) {
    flag(root, "held", true);
  }

  // The first frame may already be decoded (from cache) before this runs.
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    flag(root, "ready", true);
  }

  paint(parts);
};

/** Wires every player on the page; listeners drop when `signal` aborts. */
export const initPlayers = (signal: AbortSignal) => {
  for (const root of document.querySelectorAll<HTMLElement>("[data-player]")) {
    const parts = findParts(root);

    if (parts) {
      initPlayer(parts, signal);
    }
  }
};
