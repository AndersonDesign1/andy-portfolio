export type OgVariant =
  | { kind: "home" }
  /** A short heading and line for the preview image, like the home page's. */
  | { heading: string; kind: "page"; line: string }
  /** A picture of its own, in public/og, for a page that gets shared a lot. */
  | { alt: string; kind: "picture"; path: `/og/${string}.png` }
  | { kind: "blog"; title: string }
  | { client?: string; kind: "case-study"; title: string };

const baseUrl = "https://www.andersonjoseph.com";

/**
 * Link-preview checkers want titles of 50 to 60 characters and descriptions
 * of 120 to 125: search shows up to about 160, but social cards cut past 125.
 * Every page passes text inside those limits.
 */
const MAX_TITLE = 60;
const SITE_NAME = " | Anderson Joseph";

/** Adds the site name when it fits within a preview's title length. */
const withSiteName = (title: string) =>
  title.includes("Anderson Joseph") ||
  title.length + SITE_NAME.length > MAX_TITLE
    ? title
    : `${title}${SITE_NAME}`;

/**
 * Typographic apostrophes: some preview checkers cut a description at a
 * straight one and read "Ask Andy's AI" as "Ask Andy".
 */
const curly = (text: string) => text.replaceAll("'", "’");

export const buildPageMeta = ({
  title = "Anderson Joseph | Product Engineer for People and AI Agents",
  description = "Anderson Joseph is a product engineer in Nigeria who designs and builds fast web interfaces, full-stack apps and AI tools.",
  og,
}: {
  title?: string;
  description?: string;
  og?: OgVariant;
} = {}) => {
  const ogUrl = new URL(`${baseUrl}/api/og`);

  if (og?.kind === "home") {
    ogUrl.searchParams.set("kind", og.kind);
  } else if (og?.kind === "case-study") {
    ogUrl.searchParams.set("kind", og.kind);
    ogUrl.searchParams.set("title", og.title);

    if (og.client) {
      ogUrl.searchParams.set("client", og.client);
    }
  } else if (og?.kind === "blog") {
    ogUrl.searchParams.set("kind", og.kind);
    ogUrl.searchParams.set("title", og.title);
  } else if (og?.kind === "page") {
    // The search title and description are too long for the image to breathe.
    ogUrl.searchParams.set("title", og.heading);
    ogUrl.searchParams.set("description", og.line);
  } else {
    ogUrl.searchParams.set("title", title);
    ogUrl.searchParams.set("description", description);
  }

  const fullTitle = curly(withSiteName(title));
  const picture = og?.kind === "picture" ? og : null;

  return {
    canonical: baseUrl,
    description: curly(description),
    ogAlt: picture ? curly(picture.alt) : fullTitle,
    ogImage: picture ? `${baseUrl}${picture.path}` : ogUrl.toString(),
    title: fullTitle,
  };
};
