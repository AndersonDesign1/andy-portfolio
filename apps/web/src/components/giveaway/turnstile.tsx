import { useEffect, useRef } from "react";

import { TURNSTILE_ACTION, TURNSTILE_SITE_KEY } from "@/data/giveaway";

interface TurnstileOptions {
  action: string;
  callback: (token: string) => void;
  "error-callback": () => boolean;
  "expired-callback": () => void;
  sitekey: string;
  size: "flexible";
  theme: "dark" | "light";
}

interface TurnstileApi {
  remove: (widget: string) => void;
  render: (element: HTMLElement, options: TurnstileOptions) => string;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Runs one of these once Cloudflare's script is in, or has failed to load. */
const whenLoaded = (ready: () => void, failed: () => void) => {
  if (window.turnstile) {
    ready();

    return;
  }

  let script = document.querySelector<HTMLScriptElement>(
    `script[src="${SCRIPT}"]`
  );

  if (!script) {
    script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    document.head.append(script);
  }

  script.addEventListener("load", ready);
  script.addEventListener("error", () => {
    // The next try gets a fresh script instead of this failure.
    script.remove();
    failed();
  });
};

/**
 * Cloudflare's spam check. It hands over a token that works once, so the form
 * gives this a new `key` to get another after a failed send.
 */
export const Turnstile = ({
  onFail,
  onToken,
}: {
  onFail: (why: "blocked" | "refused") => void;
  onToken: (token: string) => void;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onFail, onToken });

  useEffect(() => {
    handlers.current = { onFail, onToken };
  }, [onFail, onToken]);

  useEffect(() => {
    let widget: string | undefined;
    let gone = false;

    const show = () => {
      if (gone || !box.current) {
        return;
      }

      widget = window.turnstile?.render(box.current, {
        action: TURNSTILE_ACTION,
        callback: (token) => handlers.current.onToken(token),
        "error-callback": () => {
          handlers.current.onFail("refused");

          return true;
        },
        "expired-callback": () => handlers.current.onToken(""),
        sitekey: TURNSTILE_SITE_KEY,
        size: "flexible",
        theme: document.documentElement.classList.contains("dark")
          ? "dark"
          : "light",
      });
    };

    whenLoaded(show, () => {
      if (!gone) {
        handlers.current.onFail("blocked");
      }
    });

    return () => {
      gone = true;

      if (widget) {
        window.turnstile?.remove(widget);
      }
    };
  }, []);

  return <div className="min-h-[65px] w-full max-w-[420px]" ref={box} />;
};
