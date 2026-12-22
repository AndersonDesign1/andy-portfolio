"use client";

import {
  Cancel01Icon,
  Copy01Icon,
  Loading03Icon,
  Share08Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState } from "react";
import { number, object, optional, string } from "zod/mini";

import { sharePairs } from "@/components/ai/chat-storage";
import { failureText } from "@/components/ai/chat-stream";
import type { ChatMessage } from "@/components/ai/chat-stream";
import { cn } from "@/lib/utils";

/** The share endpoint takes up to 20 question/answer pairs; longer chats share the latest 20. */
const MAX_SHARED_MESSAGES = 40;

const HOUR_MS = 60 * 60 * 1000;

type ShareState =
  | { type: "idle" }
  | { type: "creating" }
  | { type: "ready"; url: string; hours: number }
  | { type: "error"; message: string };

const ROW_BUTTON =
  "inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-[var(--mute)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--fg)] disabled:opacity-40 sm:min-h-8";

const linkSchema = object({
  expiresInHours: optional(number()),
  url: string(),
});

/** The link from /api/tutor/share. */
const readLink = async (response: Response) => {
  const data = linkSchema.parse(await response.json());

  return { hours: data.expiresInHours ?? 24, url: data.url };
};

/** The phone's (or OS's) share menu is available. */
const canNativeShare = () => "share" in navigator;

/**
 * "Share" under the latest answer: saves the chat as a link that lasts a day,
 * then shows it in a small sheet to copy or hand to the phone's share menu.
 * (Copy and share need a fresh tap: browsers block them after a network wait.)
 */
export const ShareButton = ({
  messages,
  busy,
}: {
  messages: ChatMessage[];
  busy: boolean;
}) => {
  const [state, setState] = useState<ShareState>({ type: "idle" });
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  /** A link is being made: a second click (or Enter) mustn't make another. */
  const sharing = useRef(false);

  /** The link already made for this exact chat, so sharing twice reuses it. */
  const made = useRef<{
    key: string;
    url: string;
    expiresAt: number;
  }>(null);

  const pairs = sharePairs(messages).slice(-MAX_SHARED_MESSAGES);
  const key = JSON.stringify(pairs);
  const open = state.type === "ready" || state.type === "error";

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timer = setTimeout(() => setCopied(false), 1500);

    return () => clearTimeout(timer);
  }, [copied]);

  const share = async () => {
    if (sharing.current) {
      return;
    }

    // Reused only while it has more than an hour left.
    const hoursLeft =
      made.current?.key === key
        ? (made.current.expiresAt - Date.now()) / HOUR_MS
        : 0;

    if (made.current && hoursLeft > 1) {
      setState({
        hours: Math.floor(hoursLeft),
        type: "ready",
        url: made.current.url,
      });

      return;
    }

    sharing.current = true;
    setState({ type: "creating" });

    try {
      const response = await fetch("/api/tutor/share", {
        body: JSON.stringify({ messages: pairs }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      if (response.ok) {
        const link = await readLink(response);
        made.current = {
          expiresAt: Date.now() + link.hours * HOUR_MS,
          key,
          url: link.url,
        };
        setState({ ...link, type: "ready" });
      } else {
        setState({ message: await failureText(response), type: "error" });
      }
    } catch {
      setState({
        message: "Couldn't create a link. Check your connection and try again.",
        type: "error",
      });
    }

    sharing.current = false;
  };

  const close = () => setState({ type: "idle" });

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard blocked: the link is selectable in the field.
    }
  };

  const nativeShare = async (url: string) => {
    try {
      await navigator.share({ title: "A chat with Andy's AI", url });
      close();
    } catch {
      // Dismissed, or not allowed: the sheet stays open with Copy.
    }
  };

  return (
    <>
      <button
        className={ROW_BUTTON}
        aria-busy={state.type === "creating"}
        disabled={busy || pairs.length === 0 || state.type === "creating"}
        onClick={share}
        type="button"
      >
        <HugeiconsIcon
          className={cn(
            state.type === "creating" &&
              "animate-spin motion-reduce:animate-none"
          )}
          icon={state.type === "creating" ? Loading03Icon : Share08Icon}
          size={14}
        />
        Share
      </button>

      <dialog
        aria-labelledby="ai-share-title"
        className="ai-sheet fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none rounded-t-[24px] bg-[var(--raised)] p-0 text-[var(--fg)] shadow-[0_24px_60px_-24px_var(--shadow),inset_0_0_0_1px_rgb(128_128_128/0.14)] backdrop:bg-black/45 backdrop:backdrop-blur-sm sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[25rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[22px]"
        onClose={close}
        ref={dialogRef}
      >
        <div className="flex flex-col gap-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <header className="flex items-center justify-between gap-3">
            <h2
              className="text-[21px] leading-snug font-[560] tracking-[-0.03em]"
              id="ai-share-title"
            >
              {state.type === "error" ? "Couldn't share" : "Share this chat"}
            </h2>
            <button
              aria-label="Close"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--mute)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--fg)] sm:size-9"
              onClick={close}
              type="button"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={18} />
            </button>
          </header>

          {state.type === "error" && (
            <p className="text-[14.5px] leading-relaxed text-[var(--fg-2)]">
              {state.message}
            </p>
          )}

          {state.type === "ready" && (
            <>
              <p className="text-[14.5px] leading-relaxed text-[var(--fg-2)]">
                Anyone with the link can read this chat and carry it on. It
                stops working in {state.hours}
                {"\u00A0"}
                {state.hours === 1 ? "hour" : "hours"}.
              </p>
              <input
                aria-label="Share link"
                className="w-full rounded-xl bg-[var(--surface)] px-3 py-3 text-base text-[var(--fg)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--fg)] sm:text-sm"
                onFocus={(event) => event.currentTarget.select()}
                readOnly
                value={state.url}
              />
              <div className="flex gap-2">
                <button
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--surface)] text-sm font-medium transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.97]"
                  onClick={() => copy(state.url)}
                  type="button"
                >
                  <HugeiconsIcon
                    icon={copied ? Tick02Icon : Copy01Icon}
                    size={16}
                  />
                  {copied ? "Copied" : "Copy link"}
                </button>
                {canNativeShare() && (
                  <button
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--fg)] text-sm font-medium text-[var(--bg)] transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97]"
                    onClick={() => nativeShare(state.url)}
                    type="button"
                  >
                    <HugeiconsIcon icon={Share08Icon} size={16} />
                    Share…
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
};
