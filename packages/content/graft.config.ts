/**
 * Shared Graft schema for Astro (`apps/web`) and Next (`apps/web-next`).
 * Agents: this is the source of truth for posts, projects, case studies and giveaways.
 * Author documents in content/<collection>/<slug>.mdx; frontmatter must match.
 *
 * Primitives from `graft add` live under graft/ and merge in via graft/index.ts.
 */
import { defineCollection, field, mergePrimitives } from "@usegraft/core";
import type { DocumentData } from "@usegraft/core";

import {
  collections as primitiveCollections,
  functions as primitiveFunctions,
} from "./graft";

const MAX_EXCERPT_LENGTH = 200;
const MAX_HEADING_LENGTH = 120;
const MAX_LABEL_LENGTH = 80;
const MAX_LINE_LENGTH = 200;
const MAX_PATH_LENGTH = 300;
const MAX_PROSE_LENGTH = 2000;
const MAX_SEO_DESCRIPTION_LENGTH = 125; // Social cards cut past 125; aim for 120 to 125.
const MAX_SEO_TITLE_LENGTH = 60;
const MAX_TITLE_LENGTH = 100;

const lines = (description: string, maxItems: number) =>
  field.array({
    description,
    maxItems,
    of: field.string({ maxLength: MAX_LINE_LENGTH }),
  });

const pathString = (description: string) =>
  field.string({
    description,
    maxLength: MAX_PATH_LENGTH,
  });

const optionalPath = (description: string) =>
  field.string({
    description,
    maxLength: MAX_PATH_LENGTH,
    optional: true,
  });

const prose = (description: string) =>
  field.text({
    description,
    maxLength: MAX_PROSE_LENGTH,
  });

// Static SQLite artifact at .graft/index.db — no database, no env vars.
export const index = "static";

/** Authored bodies are prose. Refuse executable MDX constructs at compile. */
export const mdxTrust = "restricted";

export const posts = defineCollection({
  description: "Blog posts rendered at /blog/<slug>.",
  fields: {
    categories: field.array({
      description:
        "Category labels shown on the post (titles, not references).",
      maxItems: 20,
      of: field.string(),
      optional: true,
    }),
    excerpt: field.text({
      description: "Short summary for the listing, meta description, and OG.",
      maxLength: MAX_EXCERPT_LENGTH,
    }),
    mainImage: field.object({
      description: "Hero image. Paths are site-root URLs under /blog/<slug>/.",
      fields: {
        alt: field.string({
          description: "Alternative text for SEO and accessibility.",
        }),
        caption: field.string({
          description: "Optional caption under the hero.",
          optional: true,
        }),
        src: field.string({
          description: "Public path, e.g. /blog/my-post/hero.jpg.",
        }),
      },
      optional: true,
    }),
    publishedAt: field.datetime({
      description: "ISO-8601 publish time (e.g. 2026-01-15T12:00:00.000Z).",
    }),
    seoDescription: field.text({
      description:
        "Meta and link-preview description when different from the excerpt, 120 to 125 characters.",
      maxLength: MAX_SEO_DESCRIPTION_LENGTH,
      optional: true,
    }),
    seoTitle: field.string({
      description:
        "Title for search and link previews when different from the headline, 50 to 60 characters.",
      maxLength: MAX_SEO_TITLE_LENGTH,
      optional: true,
    }),
    title: field.string({
      description: "Post headline and default <title>.",
      maxLength: MAX_TITLE_LENGTH,
    }),
  },
  name: "posts",
});

export const projects = defineCollection({
  description: "Portfolio entries listed on / and /projects.",
  fields: {
    description: prose("Short summary shown on the home and projects grids."),
    featured: field.boolean({
      description: "When true, the project appears in Selected Works on /.",
      optional: true,
    }),
    links: field.object({
      description: "Outbound and in-site destinations for this project.",
      fields: {
        caseStudy: optionalPath(
          "In-site case study path, e.g. /case-studies/welup-digital."
        ),
        github: optionalPath("Optional source repository URL."),
        live: optionalPath("Live site URL."),
      },
    }),
    metrics: field.array({
      description: "Optional highlight stats (label + value).",
      maxItems: 12,
      of: field.object({
        fields: {
          label: field.string({
            description: "Metric name, e.g. Organic Traffic.",
            maxLength: MAX_LABEL_LENGTH,
          }),
          value: field.string({
            description: "Metric value shown next to the label.",
            maxLength: MAX_LINE_LENGTH,
          }),
        },
      }),
      optional: true,
    }),
    order: field.number({
      description:
        "Display order (lower first). Matches the former JSON array.",
      int: true,
      max: 1000,
      min: 1,
    }),
    techStack: field.array({
      description:
        "Technologies listed on cards and used for category filters.",
      maxItems: 24,
      of: field.string({ maxLength: MAX_LABEL_LENGTH }),
    }),
    thumbnail: pathString("Public path for the card / hover image."),
    title: field.string({
      description: "Project name shown on / and /projects.",
      maxLength: MAX_HEADING_LENGTH,
    }),
    type: field.string({
      description: 'Either "case-study" or "standard".',
      maxLength: 20,
      pattern: /^(case-study|standard)$/u,
    }),
  },
  name: "projects",
});

export const caseStudies = defineCollection({
  description: "Long-form case studies rendered at /case-studies/<slug>.",
  fields: {
    approach: field.object({
      description: "How the work was planned and executed.",
      fields: {
        collaboration: prose("Who you worked with."),
        iterations: lines("What changed across rounds of work.", 12),
        keyDecisions: field.array({
          description: "Choices that shaped the outcome.",
          maxItems: 12,
          of: field.object({
            fields: {
              decision: field.string({
                description: "The choice that was made.",
                maxLength: MAX_LINE_LENGTH,
              }),
              rationale: field.string({
                description: "Why that choice was made.",
                maxLength: MAX_LINE_LENGTH,
              }),
            },
          }),
        }),
        methodology: prose("Overview of the process."),
        phases: field.array({
          description: "Named stages with activities.",
          maxItems: 12,
          of: field.object({
            fields: {
              activities: lines("Work done in this phase.", 12),
              duration: field.string({
                description: "How long this phase ran.",
                maxLength: MAX_LABEL_LENGTH,
              }),
              name: field.string({
                description: "Phase title.",
                maxLength: MAX_LABEL_LENGTH,
              }),
            },
          }),
        }),
        research: lines("Research inputs.", 12),
        userFeedback: prose("What users or stakeholders said."),
        wireframes: field.array({
          description: "Optional wireframe image paths.",
          maxItems: 12,
          of: field.string({ maxLength: MAX_PATH_LENGTH }),
          optional: true,
        }),
      },
    }),
    challenge: field.object({
      description: "The problem the engagement started from.",
      fields: {
        constraints: lines("Limits on time, people, or platform.", 12),
        context: prose("Business or technical backdrop."),
        metrics: lines("Starting measurements.", 12),
        problem: prose("The core problem statement."),
      },
    }),
    gallery: field.object({
      description: "Screens and artifacts shown at the bottom of the page.",
      fields: {
        images: field.array({
          description:
            "Gallery frames. Paths are site-root URLs under public/.",
          maxItems: 24,
          of: field.object({
            fields: {
              alt: field.string({
                description: "Alternative text.",
                maxLength: MAX_LINE_LENGTH,
              }),
              src: pathString("Public path, e.g. /welup-main.png."),
              title: field.string({
                description: "Caption shown under the frame.",
                maxLength: MAX_HEADING_LENGTH,
              }),
            },
          }),
        }),
      },
    }),
    goals: field.object({
      description: "What success looked like going in.",
      fields: {
        primary: lines("Primary goals.", 12),
        stakeholder: lines("Stakeholder goals.", 12),
        success: lines("Success criteria.", 12),
      },
    }),
    hero: field.object({
      description: "Title block at the top of the case study.",
      fields: {
        client: field.string({
          description: "Client or company name.",
          maxLength: MAX_HEADING_LENGTH,
        }),
        duration: field.string({
          description: "Engagement length, e.g. 6 months.",
          maxLength: MAX_LABEL_LENGTH,
        }),
        heroImage: pathString("Public path for the hero image."),
        liveUrl: optionalPath("Optional live site URL."),
        overview: prose("One-paragraph summary used as the meta description."),
        technologies: field.array({
          description: "Tools and platforms listed in the hero.",
          maxItems: 24,
          of: field.string({ maxLength: MAX_LABEL_LENGTH }),
        }),
        title: field.string({
          description: "Case study headline and default <title>.",
          maxLength: MAX_HEADING_LENGTH,
        }),
      },
    }),
    order: field.number({
      description: "Prev/next order (lower first).",
      int: true,
      max: 1000,
      min: 1,
    }),
    seoDescription: field.text({
      description:
        "Meta and link-preview description, 120 to 125 characters. Without it the story overview is used.",
      maxLength: MAX_SEO_DESCRIPTION_LENGTH,
      optional: true,
    }),
    seoTitle: field.string({
      description:
        "Title for search and link previews, 50 to 60 characters. Without it the page uses `<story title>: a case study`, plus the site name when it fits.",
      maxLength: MAX_SEO_TITLE_LENGTH,
      optional: true,
    }),
    story: field.object({
      description:
        "The case study as told on the page, in Anderson's own voice. Optional: studies without it fall back to hero, challenge and results.",
      fields: {
        links: field.array({
          description:
            "Extra links shown next to the website, e.g. source code or a blog post.",
          maxItems: 4,
          of: field.object({
            fields: {
              href: pathString("Full URL, or an in-site path like /blog/x."),
              label: field.string({
                description: "Link text, e.g. Source code.",
                maxLength: MAX_LABEL_LENGTH,
              }),
            },
          }),
          optional: true,
        }),
        media: field.array({
          description:
            "Short looping videos for the page. Slot `hero` sits under the brief; `steps` sits at the end of the last step; `step` sits inside the step its `step` number names. With no src, the poster shows instead, or nothing.",
          maxItems: 8,
          of: field.object({
            fields: {
              frame: field.select({
                description:
                  "The device the clip sits in; plain is a 16:9 film with its own stage.",
                options: ["browser", "phone", "plain"],
              }),
              label: field.string({
                description: "What the clip shows; used as alt text.",
                maxLength: MAX_LINE_LENGTH,
              }),
              poster: optionalPath(
                "Still frame shown before the clip plays; a bucket key or a public/ path."
              ),
              slot: field.select({
                description:
                  "Where the clip sits: under the brief, after the last step, or in one step.",
                options: ["hero", "steps", "step"],
              }),
              step: field.number({
                description:
                  "With slot `step`: which step the clip sits in, counting from 1.",
                int: true,
                max: 8,
                min: 1,
                optional: true,
              }),
              src: optionalPath(
                "MP4 key in the media bucket (welup-digital/hero-v1.mp4) or a path under public/ (/media/welup-hero.mp4)."
              ),
              webm: optionalPath(
                "WebM key or path. Enough on its own; offered first when there is an MP4 too."
              ),
            },
          }),
          optional: true,
        }),
        overview: prose("Opening paragraph under the title."),
        problems: field.array({
          description:
            "What went wrong along the way and how it was solved, shown after the steps.",
          maxItems: 6,
          of: field.object({
            fields: {
              heading: field.string({
                description: "The problem in a few words.",
                maxLength: MAX_HEADING_LENGTH,
              }),
              problem: field.string({
                description: "What was wrong and why it mattered.",
                maxLength: MAX_LINE_LENGTH * 2,
              }),
              solution: field.string({
                description: "What I did about it and what came of it.",
                maxLength: MAX_LINE_LENGTH * 2,
              }),
            },
          }),
          optional: true,
        }),
        outcome: field.string({
          description:
            "Where it landed, as a short plain paragraph of two sentences at most.",
          maxLength: MAX_LINE_LENGTH * 2,
          optional: true,
        }),
        steps: field.array({
          description:
            "How it went, in order. Weeks draw the bar above the steps.",
          maxItems: 8,
          of: field.object({
            fields: {
              body: field.string({
                description: "What happened in this step.",
                maxLength: MAX_LINE_LENGTH * 2,
              }),
              heading: field.string({
                description: "Step headline.",
                maxLength: MAX_HEADING_LENGTH,
              }),
              name: field.string({
                description: "Short name for the rail, e.g. Audit.",
                maxLength: MAX_LABEL_LENGTH,
              }),
              when: field.string({
                description:
                  "How long it took, e.g. 2 weeks. Leave it out when the step simply kept going.",
                maxLength: MAX_LABEL_LENGTH,
                optional: true,
              }),
            },
          }),
        }),
        title: field.string({
          description: "Page headline, e.g. Rebuilding Welup Digital.",
          maxLength: MAX_HEADING_LENGTH,
        }),
        tools: field.string({
          description: "One sentence naming the tools.",
          maxLength: MAX_LINE_LENGTH * 2,
        }),
        when: field.string({
          description: "When it ran, for the meta line.",
          maxLength: MAX_LABEL_LENGTH,
        }),
        why: prose(
          "Why the work was needed. The first sentence is set in bold."
        ),
      },
      optional: true,
    }),
    results: field.object({
      description: "Measured outcomes.",
      fields: {
        achievements: lines("Narrative wins.", 12),
        beforeAfter: field.array({
          description: "Before → after metric pairs.",
          maxItems: 12,
          of: field.object({
            fields: {
              after: field.string({
                description: "Value after the work.",
                maxLength: MAX_LABEL_LENGTH,
              }),
              before: field.string({
                description: "Value before the work.",
                maxLength: MAX_LABEL_LENGTH,
              }),
              improvement: field.string({
                description: "Short delta label, e.g. +250%.",
                maxLength: MAX_LABEL_LENGTH,
              }),
              metric: field.string({
                description: "What was measured.",
                maxLength: MAX_LABEL_LENGTH,
              }),
            },
          }),
        }),
        deliverables: lines("What shipped.", 12),
        metrics: lines("Highlight stats under the before/after grid.", 12),
        testimonials: field.array({
          description: "Optional quotes. Not all studies have these.",
          maxItems: 8,
          of: field.object({
            fields: {
              name: field.string({
                description: "Attribution name.",
                maxLength: MAX_HEADING_LENGTH,
              }),
              quote: prose("The quote itself."),
              role: field.string({
                description: "Attribution role or company.",
                maxLength: MAX_HEADING_LENGTH,
              }),
            },
          }),
          optional: true,
        }),
      },
    }),
  },
  name: "case-studies",
});

const titled = (description: string) =>
  field.object({
    description,
    fields: {
      line: field.text({
        description: "One or two plain sentences.",
        maxLength: MAX_LINE_LENGTH,
      }),
      title: field.string({
        description: "The heading above it.",
        maxLength: MAX_HEADING_LENGTH,
      }),
    },
  });

export const giveaways = defineCollection({
  description:
    "The words of each giveaway, one document per edition. /giveaway, its forms, its emails, the dashboard and the site's AI all read them, so they can't say different things. Written as Anderson: 'I' is him, 'you' is the person entering. The switch, the closing time and the edition live in apps/web/src/data/giveaway.ts.",
  fields: {
    about: field.text({
      description: "Who's building it, in one or two sentences.",
      maxLength: MAX_LINE_LENGTH,
    }),
    conditions: field.array({
      description:
        "What has to be true to enter, in order. The page counts them, and the form asks people to tick every one.",
      maxItems: 12,
      of: field.object({
        fields: {
          agree: field.text({
            description:
              "What they tick on the form, spoken by them. It's also in the email that confirms their entry.",
            maxLength: MAX_LINE_LENGTH,
          }),
          detail: field.text({
            description: "The page's explanation, spoken to them.",
            maxLength: MAX_LINE_LENGTH,
          }),
          title: field.string({
            description: "The condition in a few words.",
            maxLength: MAX_HEADING_LENGTH,
          }),
        },
      }),
    }),
    conditionsLine: field.text({
      description: "The line beside the conditions.",
      maxLength: MAX_LINE_LENGTH,
    }),
    domainPromise: field.string({
      description:
        "What someone without a domain ticks before they can send their entry.",
      maxLength: MAX_LINE_LENGTH,
    }),
    heading: field.string({
      description: "The page's headline.",
      maxLength: MAX_TITLE_LENGTH,
    }),
    iCover: lines("What Anderson is covering.", 8),
    line: field.text({
      description: "One or two sentences under the headline.",
      maxLength: MAX_LINE_LENGTH,
    }),
    madeWith: field.text({
      description:
        "The line about Graft at the end of the page; a link to graft.page follows it.",
      maxLength: MAX_LINE_LENGTH,
    }),
    name: field.string({
      description:
        "What this edition is called. It opens the headline, the page's title and what people share.",
      maxLength: MAX_HEADING_LENGTH,
    }),
    offersLabel: field.string({
      description: "The yes or no question about a discount email.",
      maxLength: MAX_LINE_LENGTH,
    }),
    otherWays: field.object({
      description: "For people the free website isn't for.",
      fields: {
        discount: titled("Startups, apps and bigger businesses."),
        redesign: titled("People who already have a website."),
        share: titled("People who know a business that needs one."),
      },
    }),
    questions: lines("Questions people can ask the site's AI in one tap.", 4),
    readFirst: field.object({
      description:
        "The pop-up on the first Enter button, asking people to read the page before they enter.",
      fields: {
        heading: field.string({
          description: "The pop-up's headline.",
          maxLength: MAX_TITLE_LENGTH,
        }),
        line: field.text({
          description: "One or two sentences.",
          maxLength: MAX_LINE_LENGTH,
        }),
      },
    }),
    steps: field.array({
      description: "What happens after someone enters, in order.",
      maxItems: 6,
      of: titled("One step."),
    }),
    title: field.string({
      description: "The giveaway's name in Studio; the site doesn't show it.",
      maxLength: MAX_TITLE_LENGTH,
    }),
    youCover: lines("What the business covers.", 8),
  },
  name: "giveaways",
});

/** One edition's words, as the site reads them. */
export type GiveawayWords = DocumentData<typeof giveaways>;

export const { collections, functions } = mergePrimitives([
  { collections: { "case-studies": caseStudies, giveaways, posts, projects } },
  { collections: primitiveCollections, functions: primitiveFunctions },
]);
