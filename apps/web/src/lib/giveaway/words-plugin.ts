import { openStaticIndex } from "@usegraft/core/static";

import { EDITION } from "./edition.ts";

const NAME = "virtual:giveaway-words";
const RESOLVED = `\0${NAME}`;

/**
 * Hands the giveaway's document in Graft to the build as a plain module. The
 * giveaway's pages, form and emails run on a Worker, which can't open Graft's
 * index file, so the words are read once here and built in.
 */
export const giveawayWords = (indexPath: string) => ({
  async load(this: { addWatchFile: (file: string) => void }, id: string) {
    if (id !== RESOLVED) {
      return;
    }

    this.addWatchFile(indexPath);
    const index = await openStaticIndex(indexPath);

    const [document] = await index.readContent({
      collection: "giveaways",
      slug: EDITION,
    });

    await index.close();

    if (!document) {
      throw new Error(`No giveaways/${EDITION} document in Graft.`);
    }

    return `export default ${JSON.stringify(document.data)};`;
  },
  name: "giveaway-words",
  resolveId: (id: string) => (id === NAME ? RESOLVED : undefined),
});
