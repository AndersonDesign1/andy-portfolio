"use client";

import { code } from "@streamdown/code";
import type { ComponentProps } from "react";
import { Streamdown } from "streamdown";

import { codeThemeDark, codeThemeLight } from "@/lib/code-themes";
import { linkSitePaths } from "@/lib/link-site-paths";

const plugins = { code };

/** Copy on code blocks and tables; no download buttons, which are noise in a chat answer. */
const controls = {
  code: { copy: true, download: false },
  table: { copy: true, download: false, fullscreen: false },
};

/** Grayscale code themes adjusted to pass WCAG AA (light, dark); see lib/code-themes. */
const SHIKI_THEMES: [typeof codeThemeLight, typeof codeThemeDark] = [
  codeThemeLight,
  codeThemeDark,
];

/** A path on this site: one "/" not followed by "/", "\\" or whitespace, which browsers would read as another host. */
const SITE_PATH = /^\/(?![/\\\s])/u;

const isSitePath = (href: string) => href === "/" || SITE_PATH.test(href);

/**
 * Links in a reply: pages on this site open in the same tab (the chat is
 * saved, so coming back shows it again); https and mail links open in a new
 * tab; anything else stays plain text.
 */
const ReplyLink = ({
  children,
  href = "",
  node: _node,
  ...rest
}: ComponentProps<"a"> & { node?: unknown }) => {
  const external = /^(?:https:|mailto:)/iu.test(href);

  if (!(isSitePath(href) || external)) {
    return <span>{children}</span>;
  }

  return (
    <a
      {...rest}
      data-streamdown="link"
      href={href}
      rel={external ? "noopener noreferrer" : undefined}
      target={external ? "_blank" : undefined}
    >
      {children}
    </a>
  );
};

const components = { a: ReplyLink };

/**
 * A reply as Markdown, via Streamdown (the renderer behind AI Elements'
 * Message). While text streams it closes unfinished bold, lists and code
 * fences, so raw `**` or half a code block never flashes on screen. Code
 * blocks get Shiki highlighting and a copy button. Output is sanitized and
 * raw HTML from the model is not rendered.
 */
export const ReplyText = ({
  text,
  streaming = false,
}: {
  text: string;
  streaming?: boolean;
}) => (
  <Streamdown
    className="ai-reply"
    components={components}
    controls={controls}
    isAnimating={streaming}
    plugins={plugins}
    shikiTheme={SHIKI_THEMES}
    skipHtml
  >
    {linkSitePaths(text)}
  </Streamdown>
);
