import { actions } from "astro:actions";
import { useState } from "react";

import { Turnstile } from "@/components/giveaway/turnstile";

const WORDS = {
  failed: "It didn't pass here. Reload the page to try again.",
  passed: "It works. People can send the form from this site.",
  waiting: "Tick the box if it shows one.",
};

/** The forms' spam check, tried from the dashboard while the forms are shut. */
export const CheckTest = () => {
  const [state, setState] = useState<keyof typeof WORDS>("waiting");

  const test = async (check: string) => {
    if (!check) {
      return;
    }

    try {
      const { data } = await actions.giveaway.testCheck({ check });
      setState(data?.passed ? "passed" : "failed");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="grid gap-3">
      <Turnstile
        onFail={() => setState("failed")}
        onToken={(token) => {
          void test(token);
        }}
      />
      <output>{WORDS[state]}</output>
    </div>
  );
};
