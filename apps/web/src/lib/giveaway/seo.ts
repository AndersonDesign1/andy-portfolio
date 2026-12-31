import { CLOSES_AT, DATES, OPENS_AT, WORDS } from "@/data/giveaway";
import type { OgVariant } from "@/lib/seo";
import { SOCIAL_LINKS } from "@/lib/site";

/**
 * How the giveaway reads in search and when someone shares it. True before it
 * opens and while it's open, because other sites keep what they first saw.
 */
export const GIVEAWAY_TITLE = `${WORDS.name}: Free Small Business Websites`;

export const GIVEAWAY_DESCRIPTION = `Anderson Joseph is building free websites for small businesses, with a year of hosting covered. Enter from ${DATES}.`;

const PICTURE = "/og/giveaway-2-0.png";

export const GIVEAWAY_PICTURE: OgVariant = {
  alt: `${WORDS.name}. Free websites for small businesses, ${DATES}.`,
  kind: "picture",
  path: PICTURE,
};

/** What the page is, for search engines: an offer with a start and an end. */
export const giveawayData = (site: URL) => {
  const url = new URL("/giveaway", site).href;

  const anderson = {
    "@id": `${site}#me`,
    "@type": "Person",
    name: "Anderson Joseph",
    sameAs: SOCIAL_LINKS.map(({ href }) => href),
    url: site.href,
  };

  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    author: anderson,
    description: GIVEAWAY_DESCRIPTION,
    inLanguage: "en",
    isPartOf: { "@type": "WebSite", name: "Anderson Joseph", url: site.href },
    mainEntity: {
      "@type": "Offer",
      description: WORDS.line,
      itemOffered: {
        "@type": "Service",
        name: "A website for a small business",
        serviceType: "Web design and development",
      },
      name: WORDS.name,
      offeredBy: { "@id": anderson["@id"] },
      url,
      validFrom: OPENS_AT.toISOString(),
      validThrough: CLOSES_AT.toISOString(),
    },
    name: GIVEAWAY_TITLE,
    primaryImageOfPage: new URL(PICTURE, site).href,
    url,
  };
};
