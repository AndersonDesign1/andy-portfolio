export type OgVariant =
  | { kind: "home" }
  | { kind: "blog"; title: string }
  | { client?: string; kind: "case-study"; title: string };

const baseUrl = "https://www.andersonjoseph.com";

/** Link previews cut titles past about 60 characters. */
const MAX_TITLE = 60;
const SITE_NAME = " | Anderson Joseph";

/** Adds the site name when it fits within a preview's title length. */
const withSiteName = (title: string) =>
  title.includes("Anderson Joseph") ||
  title.length + SITE_NAME.length > MAX_TITLE
    ? title
    : `${title}${SITE_NAME}`;

export const buildPageMeta = ({
  title = "Anderson Joseph | Product Engineer",
  description = "Anderson Joseph is a product engineer in Nigeria who designs and builds fast web interfaces, full-stack products, and tools for people and AI agents.",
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
  } else {
    ogUrl.searchParams.set("title", title);
    ogUrl.searchParams.set("description", description);
  }

  return {
    canonical: baseUrl,
    description,
    ogImage: ogUrl.toString(),
    title: withSiteName(title),
  };
};
