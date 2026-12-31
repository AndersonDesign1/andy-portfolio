/**
 * The database through Cloudflare Hyperdrive. This version is for every build
 * except Cloudflare's, where astro.config.mjs swaps in hyperdrive.cloudflare.ts.
 */
export const hyperdriveUrl = (): string | undefined => undefined;
