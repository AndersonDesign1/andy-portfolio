"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

import {
  CHAT_TTL_MS,
  parseSavedChat,
  readRaw,
  saveChat,
  useSavedChatRaw,
  watchSavedChat,
} from "@/components/ai/chat-storage";
import type { StoredMessage } from "@/components/ai/chat-storage";
import {
  failureText,
  GENERIC_FAILURE,
  readStream,
} from "@/components/ai/chat-stream";
import type { ChatMessage, ChatStatus } from "@/components/ai/chat-stream";

/** Recent messages sent with each question; the assistant trims to its own limit. */
const HISTORY_SENT = 20;

const STOPPED_TEXT = "Stopped before an answer arrived.";

const OFFLINE_TEXT =
  "Couldn't reach Andy's AI. Check your connection and try again.";

let nextId = 0;

/** Saved messages with negative ids, so they can never collide with new ones. */
let nextSeedId = 0;

const seed = (messages: StoredMessage[]): ChatMessage[] =>
  messages.map((message) => {
    nextSeedId -= 1;

    return { ...message, id: nextSeedId };
  });

/**
 * The conversation with /api/tutor: messages, streaming state, sending,
 * stopping and clearing. Failed and stopped replies stay visible but are
 * never sent back as history. The chat is kept on this device for an hour
 * (see chat-storage), so a reload picks up where the visitor left off, and
 * every open tab shows the same one.
 */
export const useChatSession = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const abortRef = useRef<AbortController>(null);
  /** False until the saved chat has been read, so the empty first render doesn't wipe it. */
  const [restored, setRestored] = useState(false);
  /** The chat as restored; saving it unchanged would renew its hour on every visit. */
  const [restoredMessages, setRestoredMessages] = useState<ChatMessage[]>();
  /** The restored chat as stored. */
  const [restoredRaw, setRestoredRaw] = useState("");
  /** When the chat last changed; a question after an hour idle starts a new chat. */
  const lastActivity = useRef(0);
  const busy = status !== "idle";
  const savedRaw = useSavedChatRaw();

  /** The saved chat as this tab last read or wrote it; anything else came from another tab. */
  const known = useRef("");

  /** Shows a saved chat (or an empty one) as this tab's own. */
  const adopt = (raw: string) => {
    const seeded = seed(parseSavedChat(raw)?.messages ?? []);

    setMessages(seeded);
    setRestoredMessages(seeded);
    setRestoredRaw(raw);
  };

  // Once hydrated, load the chat saved on this device.
  if (!restored && savedRaw !== null) {
    setRestored(true);

    if (parseSavedChat(savedRaw)) {
      adopt(savedRaw);
    }
  }

  // Another tab saved or cleared the chat: follow it, so asking here next
  // carries it on. While answering, the save below catches up instead.
  const followOtherTab = useEffectEvent((raw: string) => {
    if (!busy) {
      adopt(raw);
    }
  });

  useEffect(() => watchSavedChat(followOtherTab), []);

  // Saved once each answer settles (an empty chat clears the saved one).
  useEffect(() => {
    if (!restored || status !== "idle") {
      return;
    }

    if (messages === restoredMessages) {
      known.current = restoredRaw;
      // The hour keeps counting from when the chat was last saved.
      lastActivity.current = parseSavedChat(restoredRaw)?.savedAt ?? 0;

      return;
    }

    const current = readRaw();

    // Another tab saved or cleared the chat during this answer: add the new
    // question and answer to what's there now, instead of overwriting it.
    if (messages.length > 0 && current !== known.current) {
      const theirs = parseSavedChat(current)?.messages ?? [];
      known.current = current;
      setMessages([...seed(theirs), ...messages.slice(-2)]);

      return;
    }

    saveChat(messages);
    known.current = readRaw();
    lastActivity.current = Date.now();
  }, [messages, restored, restoredMessages, restoredRaw, status]);

  const stream = async (
    history: { content: string; role: ChatMessage["role"] }[],
    replyId: number
  ) => {
    const updateReply = (patch: Partial<ChatMessage>) =>
      setMessages((current) =>
        current.map((m) => (m.id === replyId ? { ...m, ...patch } : m))
      );

    const controller = new AbortController();
    abortRef.current = controller;
    let connected = false;
    let received = false;

    try {
      const response = await fetch("/api/tutor", {
        body: JSON.stringify({ messages: history }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
        signal: controller.signal,
      });

      connected = true;

      if (response.ok && response.body) {
        await readStream(response.body, (text) => {
          // Blank until the first word: not an answer yet.
          if (text.trim()) {
            received = true;
            setStatus("answering");
            updateReply({ content: text });
          }
        });

        if (!received) {
          updateReply({ content: GENERIC_FAILURE, failed: true });
        }
      } else {
        updateReply({ content: await failureText(response), failed: true });
      }
    } catch {
      const { aborted } = controller.signal;

      // A reply cut off partway keeps the text it got; an empty one says why.
      if (received) {
        updateReply({ dropped: !aborted, stopped: true });
      } else if (aborted) {
        updateReply({ content: STOPPED_TEXT, failed: true });
      } else {
        // The server answered but ended without a word: every model failed.
        updateReply({
          content: connected ? GENERIC_FAILURE : OFFLINE_TEXT,
          failed: true,
        });
      }
    }

    // After the try rather than in a finally (React Compiler can't lower one);
    // the catch above swallows everything, so this always runs.
    abortRef.current = null;
    setStatus("idle");
  };

  /**
   * Starts a question; false (nothing sent) when it's empty or an answer is
   * still coming. `replaceLast` swaps out the last question and answer (retry).
   */
  const send = (raw: string, replaceLast = false): boolean => {
    const question = raw.trim();

    if (!question || busy) {
      return false;
    }

    // An hour after the last message the chat has expired, even if this tab
    // stayed open: the new question starts a fresh chat instead of saving the
    // old one again with a new hour.
    const expired =
      messages.length > 0 && Date.now() - lastActivity.current >= CHAT_TTL_MS;

    /** What stays before the new question: nothing once expired, minus the last exchange on retry. */
    const keep = (list: ChatMessage[]) => {
      if (expired) {
        return [];
      }

      return replaceLast ? list.slice(0, -2) : list;
    };

    const kept = keep(messages);

    const history = [
      ...kept.flatMap(({ role, content, failed, stopped }) =>
        failed || stopped || !content.trim() ? [] : [{ content, role }]
      ),
      { content: question, role: "user" as const },
    ].slice(-HISTORY_SENT);

    const replyId = nextId + 1;
    nextId += 2;

    setMessages((current) => [
      ...keep(current),
      { content: question, id: replyId - 1, role: "user" },
      { content: "", id: replyId, role: "assistant" },
    ]);
    setStatus("thinking");
    stream(history, replyId);

    return true;
  };

  /** Asks the last question again, replacing its answer. */
  const retry = () => {
    const last = messages.findLast((m) => m.role === "user");

    if (last && messages.at(-1)?.role === "assistant") {
      send(last.content, true);
    }
  };

  const stop = () => {
    abortRef.current?.abort();
  };

  const clear = () => {
    abortRef.current?.abort();
    setMessages([]);
  };

  // Leaving the page stops an in-flight reply.
  useEffect(() => () => abortRef.current?.abort(), []);

  return { busy, clear, messages, ready: restored, retry, send, status, stop };
};
