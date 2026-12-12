/** Pages of this site a chat reply may name by path. */
const SITE_PATH =
  /(?<before>^|[\s“"'])(?<path>\/(?:contact|projects|about|blog|ai|case-studies\/[a-z0-9-]+|blog\/[a-z0-9-]+))(?=$|[\s.,;:!?)”"'])/gu;

/** Fenced code blocks and inline code, kept apart so paths in code stay as typed. */
const CODE = /(?<code>```[\s\S]*?(?:```|$)|`[^`\n]*`)/u;

/**
 * Turns a bare "/contact" in a reply's prose into a Markdown link, so a path
 * the model printed instead of linking still takes the visitor there. A link
 * target such as "](/contact)" follows "(", which the pattern never matches,
 * and code (fenced or inline) is left alone.
 */
export const linkSitePaths = (text: string) =>
  text
    .split(CODE)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replaceAll(
            SITE_PATH,
            (_match, before: string, path: string) =>
              `${before}[${path}](${path})`
          )
    )
    .join("");
