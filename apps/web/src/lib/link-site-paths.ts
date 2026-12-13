/** Pages of this site a chat reply may name by path. */
const SITE_PATH =
  /(?<before>^|[\s“"'])(?<path>\/(?:contact|projects|about|blog|ai|case-studies\/[a-z0-9-]+|blog\/[a-z0-9-]+))(?=$|[\s.,;:!?)”"'])/gu;

/**
 * Code to leave alone: a fence of three or more backticks or tildes up to a
 * closing fence of the same kind (or the end, while a reply streams in), and
 * inline code opened by any run of backticks and closed by a run of the same
 * length, as Markdown reads them.
 */
const CODE =
  /(?<fence>^[ \t]{0,3}(?<mark>`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:\n[ \t]{0,3}\k<mark>[`~]*[ \t]*(?=\n|$)|(?![\s\S]))|(?![\s\S])))|(?<run>`+)[\s\S]*?(?<!`)\k<run>(?!`)/gmu;

const linkProse = (prose: string) =>
  prose.replaceAll(
    SITE_PATH,
    (_match, before: string, path: string) => `${before}[${path}](${path})`
  );

/**
 * Turns a bare "/contact" in a reply's prose into a Markdown link, so a path
 * the model printed instead of linking still takes the visitor there. A link
 * target such as "](/contact)" follows "(", which the pattern never matches,
 * and code (fenced or inline) is left alone.
 */
export const linkSitePaths = (text: string) => {
  const parts: string[] = [];
  let last = 0;

  for (const match of text.matchAll(CODE)) {
    parts.push(linkProse(text.slice(last, match.index)), match[0]);
    last = match.index + match[0].length;
  }

  parts.push(linkProse(text.slice(last)));

  return parts.join("");
};
