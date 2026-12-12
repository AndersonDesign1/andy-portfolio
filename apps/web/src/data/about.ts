/** The About page's story, also given to Andy's AI as facts about Anderson. */

export interface Chapter {
  /** The paragraph; key figures are wrapped in <b>. */
  body: string;
  facts: string[];
  heading: string;
  /** The short name on the rail. */
  label: string;
  year: string;
}

export const CHAPTERS: Chapter[] = [
  {
    body: "I won a scholarship to learn one tech skill for a year. I picked development because I wanted to know how computers work, and that curiosity never left.",
    facts: [],
    heading: "A scholarship, and a choice",
    label: "A scholarship",
    year: "Start",
  },
  {
    body: "Welup Digital hired me as their <b>first developer</b>. I built client sites from scratch, moved into full web apps, and taught web development at Welup Academy.",
    facts: ["Since Sept 2021", "Welup Academy"],
    heading: "My first job, at Welup Digital",
    label: "Welup Digital",
    year: "2021",
  },
  {
    body: "The first Welup Digital site kept getting DDoSed, the pages were slow, and nothing ranked. I rebuilt the platform with a CMS the team could edit and took over <b>SEO for Welup Digital and its clients</b>.",
    facts: ["Traffic up 300% after the relaunch", "50% faster"],
    heading: "Rebuilding, and getting found",
    label: "Getting found",
    year: "2023",
  },
  {
    body: "I spent six months at PromptEarn on SEO and affiliate growth. Fixing speed halved the bounce rate, organic traffic rose <b>250%</b>, and affiliates grew from <b>40,000 to 93,000</b>.",
    facts: ["May to Oct 2024", "Bounce rate halved"],
    heading: "Growth, with numbers",
    label: "PromptEarn",
    year: "2024",
  },
  {
    body: "I moved Tare Gems from manual WhatsApp orders to an automated store, built storefronts and a site builder at Flik, and shipped client web apps at Zumera.",
    facts: ["Flik", "Tare Gems", "Zumera"],
    heading: "Products, end to end",
    label: "Products",
    year: "2025",
  },
  {
    body: "Today I build products end to end and make open-source tools like <b>Graft</b> and <b>Smol</b>. This site runs on Graft.",
    facts: ["Open source", "MIT licensed"],
    heading: "Products, and my own tools",
    label: "Now",
    year: "Now",
  },
];
