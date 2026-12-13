/**
 * What Andy's AI knows about Anderson: the same facts the site shows, put
 * into plain text for the system prompt. Built from the case studies and
 * posts (read raw at build time, so the Worker needs no file system), the
 * About story and the work lists. Nothing here is invented: if it isn't on
 * the site, the AI doesn't know it.
 */
import { parse } from "yaml";
import { z } from "zod";

import { CHAPTERS } from "@/data/about";
import { ARCHIVE_LINES, FEATURED_WORK, WORK_HISTORY } from "@/data/work";
import { CONTACT_EMAIL, SOCIAL_LINKS } from "@/lib/site";

const text = z.string().optional();

/** The parts of a case study's frontmatter the AI reads. */
const caseStudySchema = z.object({
  hero: z.object({ client: text, liveUrl: text }).optional(),
  story: z
    .object({
      outcome: text,
      overview: text,
      problems: z
        .array(z.object({ heading: text, problem: text, solution: text }))
        .optional(),
      steps: z.array(z.object({ body: text, heading: text })).optional(),
      title: text,
      tools: text,
      when: text,
      why: text,
    })
    .optional(),
});

/** The parts of a post's frontmatter the AI reads. */
const postSchema = z.object({ excerpt: text, title: text });

const caseStudyFiles = import.meta.glob<string>(
  "../../../../packages/content/content/case-studies/*.mdx",
  { eager: true, import: "default", query: "?raw" }
);

const postFiles = import.meta.glob<string>(
  "../../../../packages/content/content/posts/*.mdx",
  { eager: true, import: "default", query: "?raw" }
);

/** A file's frontmatter (the YAML between its `---` lines), checked against `schema`. */
const frontmatter = <T>(raw: string, schema: z.ZodType<T>): T | undefined => {
  const yaml = /^---\r?\n(?<yaml>[\s\S]*?)\r?\n---/u.exec(raw)?.groups?.yaml;

  if (!yaml) {
    return undefined;
  }

  try {
    const parsed = schema.safeParse(parse(yaml));

    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

const slugOf = (path: string) =>
  path
    .split("/")
    .at(-1)
    ?.replace(/\.mdx$/u, "") ?? "";

const stripTags = (html: string) => html.replaceAll(/<[^>]+>/gu, "");

const caseStudyText = (path: string, raw: string): string => {
  const file = frontmatter(raw, caseStudySchema);

  if (!file) {
    return "";
  }

  const { hero, story } = file;

  if (!story?.title) {
    return "";
  }

  const slug = slugOf(path);

  const lines = [
    `### ${story.title} (/case-studies/${slug})`,
    hero?.client ? `Client: ${hero.client}. When: ${story.when ?? ""}.` : "",
    hero?.liveUrl ? `Live site: ${hero.liveUrl}` : "",
    story.overview ?? "",
    story.why ? `Why: ${story.why}` : "",
    ...(story.steps ?? []).map((step) =>
      step.heading ? `- ${step.heading}: ${step.body ?? ""}` : ""
    ),
    ...(story.problems ?? []).map((problem) =>
      problem.heading
        ? `- Problem, ${problem.heading}: ${problem.problem ?? ""} Fix: ${problem.solution ?? ""}`
        : ""
    ),
    story.outcome ? `Where it is now: ${story.outcome}` : "",
    story.tools ? `Built with: ${story.tools}` : "",
  ];

  return lines.filter(Boolean).join("\n");
};

const postText = (path: string, raw: string): string => {
  const post = frontmatter(raw, postSchema) ?? {};

  return post.title
    ? `- "${post.title}" (/blog/${slugOf(path)}): ${post.excerpt ?? ""}`
    : "";
};

const caseStudies = Object.entries(caseStudyFiles)
  .flatMap(([path, raw]) => caseStudyText(path, raw) || [])
  .join("\n\n");

const posts = Object.entries(postFiles)
  .flatMap(([path, raw]) => postText(path, raw) || [])
  .join("\n");

const featured = FEATURED_WORK.map(
  (work) =>
    `- ${work.name} (${work.year}, ${work.href}): ${stripTags(work.outcome)}`
).join("\n");

const archive = Object.values(ARCHIVE_LINES)
  .map((line) => `- ${line.name}: ${line.kind}. ${line.result}.`)
  .join("\n");

const history = WORK_HISTORY.map(
  (job) => `- ${job.name} (${job.when}): ${job.note}`
).join("\n");

const story = CHAPTERS.map(
  (chapter) =>
    `- ${chapter.year}, ${chapter.heading}: ${stripTags(chapter.body)}${
      chapter.facts.length > 0 ? ` (${chapter.facts.join("; ")})` : ""
    }`
).join("\n");

const socials = SOCIAL_LINKS.map((link) => `${link.label}: ${link.href}`).join(
  ", "
);

/** Pages the AI may link to, as Markdown links. */
export const SITE_PAGES = [
  "/ (home)",
  "/projects (all his work)",
  "/about (how he got here)",
  "/blog (his posts)",
  "/contact (send him a message)",
  ...FEATURED_WORK.map((work) => `${work.href} (${work.name} case study)`),
];

/** Everything the AI knows about Anderson, as Markdown reference text. */
export const ANDERSON_FACTS = `### Who he is
Anderson Joseph is a developer who works from Nigeria with teams anywhere. He builds products for people and AI agents: web interfaces, full-stack systems, and tools built for AI agents. He also does SEO and growth work.
In his words: "I keep things simple and fast." He starts with the problem, says plainly what he's changing and why, and writes code that teams and AI agents can keep building on.
His philosophy for work has three parts: make it feel obvious (if people have to stop and think about the interface, it isn't done), own what's underneath (a good screen needs a solid product behind it), and build for agents from day one (what he ships should work for AI agents as well as people). He builds layout, type and motion in code, works from the interface down to the data, and puts structured content and tools in from the first commit.

### His story
${story}

### Where he has worked
${history}

### Featured work
${featured}

### Other client sites
${archive}

### Case studies
${caseStudies}

### Blog posts
${posts}

### Reaching him
- The contact page at /contact has a form that reaches him directly. Email: ${CONTACT_EMAIL}.
- ${socials}.
- His resume is linked from the home page.

### Pages on this site you can link to
${SITE_PAGES.map((page) => `- ${page}`).join("\n")}`;
