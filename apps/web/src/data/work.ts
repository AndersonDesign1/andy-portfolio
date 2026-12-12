/**
 * How the work reads on / and /projects, in Anderson's own words. Links,
 * pictures and order come from the Graft projects collection where a
 * project has an entry there; Graft itself is the one featured piece without
 * one.
 */

export interface FeaturedWork {
  /** The label of the link, e.g. "Read the case study". */
  go: string;
  href: string;
  /** The live site on a display on a desk; it also opens the case study. */
  image: { alt: string; src: string };
  /** One short result line, shown under the name on the home page. */
  line: string;
  /** The short name under the picture. */
  name: string;
  /** What I did and what came of it, for /projects. Wrap figures in <b>. */
  outcome: string;
  title: string;
  year: string;
}

export const FEATURED_WORK: FeaturedWork[] = [
  {
    go: "Read the case study",
    href: "/case-studies/graft",
    image: {
      alt: "The Graft homepage on a display, on a pale desk",
      src: "/desk/graft.webp",
    },
    line: "My open source CMS for agents and editors. This site runs on it.",
    name: "Graft",
    outcome:
      "Other CMS tools bolt AI on later, while non-technical teams still need a dashboard. Graft keeps content in code for agents, gives editors a dashboard, and <b>this site runs on it</b>.",
    title: "Graft, my open source CMS",
    year: "2026",
  },
  {
    go: "Read the case study",
    href: "/case-studies/pdfoctopus",
    image: {
      alt: "The PDFoctopus editor with a contract open, on a display, on a pale desk",
      src: "/desk/pdfoctopus.webp",
    },
    line: "My open source PDF editor. Files stay on your device.",
    name: "PDFoctopus",
    outcome:
      "Most free PDF editors upload your file first. PDFoctopus keeps it on your device and <b>changes the real text</b> on the page, in the browser and on the desktop.",
    title: "PDFoctopus, my open source PDF editor",
    year: "2026",
  },
  {
    go: "Read the case study",
    href: "/case-studies/welup-digital",
    image: {
      alt: "The Welup Digital homepage on a display, on a pale desk",
      src: "/desk/welup-digital.webp",
    },
    line: "Traffic up 300% and pages 50% faster after the rebuild.",
    name: "Welup Digital",
    outcome:
      "I built Welup Digital's first site from scratch, watched it get DDoSed, then rebuilt it with a CMS the team could edit. Traffic went up <b>300%</b> and pages loaded <b>50% faster</b>.",
    title: "Rebuilding Welup Digital",
    year: "2021 – now",
  },
  {
    go: "Read the case study",
    href: "/case-studies/tare-gems",
    image: {
      alt: "The Tare Gems store on a display, on a pale desk",
      src: "/desk/tare-gems.webp",
    },
    line: "From WhatsApp orders to a store that takes payments on its own.",
    name: "Tare Gems",
    outcome:
      "Tare Gems used to take every anime fashion order manually over WhatsApp. Now buyers pick from <b>hundreds of products</b> with live stock, pay online, and Tare Gems just gets a delivery alert.",
    title: "Tare Gems",
    year: "2025",
  },
  {
    go: "Read the case study",
    href: "/case-studies/flik",
    image: {
      alt: "The Flik homepage on a display, on a pale desk",
      src: "/desk/flik.webp",
    },
    line: "Storefronts, a site builder and analytics for African creators.",
    name: "Flik",
    outcome:
      "Built like Gumroad for African creators, with custom storefronts like Shopify. I built Flik's <b>storefronts</b>, <b>site builder</b>, and <b>analytics</b>.",
    title: "Flik",
    year: "Dec 2025 – now",
  },
  {
    go: "Read the case study",
    href: "/case-studies/mykrogrid",
    image: {
      alt: "The MykroGrid homepage, solar panels under the line Powering Nigeria's Growth, on a display",
      src: "/desk/mykrogrid.webp",
    },
    line: "The frontend for solar grids powering hospitals and universities.",
    name: "MykroGrid",
    outcome:
      "I built MykroGrid's frontend from their in-house designer's Figma files. MykroGrid runs solar grids for <b>hospitals</b>, <b>universities</b>, homes and markets across Nigeria.",
    title: "MykroGrid",
    year: "2026",
  },
  {
    go: "Read the case study",
    href: "/case-studies/simph-tech",
    image: {
      alt: "The Simph Tech homepage, We build brands that communicate clearly, on a display",
      src: "/desk/simph-tech.webp",
    },
    line: "An agency site I build and run on Cloudflare Workers.",
    name: "Simph Tech",
    outcome:
      "I built Simph Tech's first site from Figma, then moved it to <b>Cloudflare Workers</b>. When the team redesigned it, I ported their design onto my stack.",
    title: "Simph Tech",
    year: "2025 – now",
  },
];

interface ArchiveLine {
  kind: string;
  name: string;
  result: string;
}

/** The plain list under the featured work, keyed by Graft project slug. */
export const ARCHIVE_LINES = {
  "aristeia-properties": {
    kind: "Real estate site",
    name: "Aristeia Properties",
    result: "Listings and estates",
  },
  "craigwal-petroshore": {
    kind: "Custom company site",
    name: "Craigwal Petroshore",
    result: "Services and projects",
  },
  "dubiss-forex-academy": {
    kind: "Site and SEO foundation",
    name: "Dubiss Forex Academy",
    result: "A school with 52,000+ traders",
  },
  "new-hampshire-capital": {
    kind: "Finance website",
    name: "New Hampshire Capital",
    result: "Sectors and newsletter",
  },
  "prompt-earn": {
    kind: "SEO and affiliate growth",
    name: "PromptEarn",
    result: "Google traffic +250%, PageSpeed 45 → 80",
  },
  "the-wealthy-post": {
    kind: "Performance and SEO",
    name: "The Wealthy Post",
    result: "Load time 15s → 3s, Google traffic doubled",
  },
  "urabus-renewable-energies": {
    kind: "Clean energy site",
    name: "Urabus Renewable Energies",
    result: "Solar, EV and payment plans",
  },
} satisfies Record<string, ArchiveLine>;

const archiveLines = new Map<string, ArchiveLine>(
  Object.entries(ARCHIVE_LINES)
);

/** The archive line for a Graft project slug, if it has one. */
export const archiveLineFor = (slug: string): ArchiveLine | undefined =>
  archiveLines.get(slug);

export const WORK_HISTORY = [
  {
    name: "Welup Digital",
    note: "First developer hire. Built and rebuilt the platform, handled SEO, and taught at Welup Academy.",
    when: "2021 – now",
  },
  {
    name: "Flik",
    note: "Built the storefronts, site builder, and analytics dashboard.",
    when: "Dec 2025 – now",
  },
  {
    name: "Zumera",
    note: "Built client web apps, front to back.",
    when: "2025 – 2026",
  },
  {
    name: "PromptEarn",
    note: "SEO and affiliate growth. Organic traffic up 250%, affiliates from 40k to 93k.",
    when: "2024",
  },
  {
    name: "On my own",
    note: "Stores and sites for clients across energy, finance, property, and retail.",
    when: "2020 – now",
  },
];

export const EDUCATION = [
  {
    name: "Meta Front-End Engineer",
    note: "Meta, via Coursera",
    when: "2023 – 2024",
  },
  {
    name: "SEO Specialization",
    note: "UC Davis, via Coursera",
    when: "2023 – 2024",
  },
  {
    name: "Leadership Development",
    note: "McKinsey Forward Program",
    when: "2024",
  },
  { name: "Project Management", note: "Google, via Coursera", when: "2023" },
  { name: "Computer Science", note: "NABTEB", when: "2021 – 2022" },
  { name: "Web Development", note: "Edobits ICT Academy", when: "2020 – 2021" },
];
