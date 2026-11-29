/**
 * Case study clips live in the R2 bucket `andy-portfolio-media`, served from a
 * public base URL (a custom domain on the bucket, e.g.
 * https://media.andersonjoseph.com). Set it at build time as PUBLIC_MEDIA_URL.
 * A plain URL keeps the site host-agnostic: the same build works on
 * Cloudflare Workers and on Vercel, with no Worker binding. See MEDIA.md.
 */

const readBase = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return;
  }

  const trimmed = value.trim().replace(/\/+$/u, "");

  return trimmed.length > 0 ? trimmed : undefined;
};

/** Public base URL of the media bucket, without a trailing slash. */
export const MEDIA_BASE = readBase(import.meta.env.PUBLIC_MEDIA_URL);

/** Origin of the media bucket, for a preconnect hint. */
export const MEDIA_ORIGIN = MEDIA_BASE ? new URL(MEDIA_BASE).origin : undefined;

/**
 * Turns a media path from the content into a loadable URL.
 *
 * - `https://…` is used as is.
 * - `/media/…` (leading slash) is a file in apps/web/public.
 * - `case-studies/…` (no leading slash) is a key in the media bucket. It needs
 *   PUBLIC_MEDIA_URL; without it the key resolves to nothing, so the page
 *   keeps showing the still instead of a broken player.
 */
export const mediaUrl = (path?: string): string | undefined => {
  const value = path?.trim();

  if (!value) {
    return;
  }

  if (/^https?:\/\//u.test(value) || value.startsWith("/")) {
    return value;
  }

  return MEDIA_BASE ? `${MEDIA_BASE}/${value}` : undefined;
};
