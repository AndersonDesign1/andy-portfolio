/**
 * Calls the giveaway's functions inside the site's own process. They go
 * through Graft's handler, so input checks, access rules, the rate limit and
 * the audit log all apply, but no request from outside can reach them.
 */
import { createFunctionsHandler } from "@usegraft/core";
import type {
  AnyGraftFunction,
  FunctionActor,
  FunctionInput,
  FunctionOutput,
} from "@usegraft/core";
import type { Database } from "@usegraft/db";

import * as functions from "./functions.ts";
import { ENTER, OWN } from "./scopes.ts";

export { DECISIONS, ROUTES } from "./entry.ts";

export type { EntryRecord } from "./entry.ts";

export type { SaveOutcome } from "./functions.ts";

/** Someone on the site, known only by a hash. They can enter and confirm. */
export const visitor = (key: string): FunctionActor => ({
  id: `visitor:${key}`,
  kind: "human",
  scopes: [ENTER],
});

/** Me, once the dashboard has checked its sign-in. */
export const OWNER: FunctionActor = {
  id: "owner",
  kind: "human",
  scopes: [OWN],
};

/** A function that said no; `code` is Graft's, like RATE_LIMITED. */
export class GiveawayError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "GiveawayError";
    this.code = code;
  }
}

/** The giveaway's functions for one caller, on one request's database. */
export const giveaway = (db: Database, actor: FunctionActor) => {
  const handle = createFunctionsHandler({
    actor: () => actor,
    db,
    functions,
  });

  const call =
    <TFunction extends AnyGraftFunction>({ name }: TFunction) =>
    async (
      input: FunctionInput<TFunction>
    ): Promise<FunctionOutput<TFunction>> => {
      const response = await handle(
        new Request(`https://giveaway.internal/${name}`, {
          body: JSON.stringify(input),
          method: "POST",
        })
      );

      const { data, error, message } = await response.json();

      if (!response.ok) {
        throw new GiveawayError(error, message);
      }

      return data;
    };

  return {
    claimResult: call(functions.claimResult),
    confirmEntry: call(functions.confirmEntry),
    decideEntry: call(functions.decideEntry),
    listEntries: call(functions.listEntries),
    releaseConfirmation: call(functions.releaseConfirmation),
    releaseResult: call(functions.releaseResult),
    saveEntry: call(functions.saveEntry),
  };
};
