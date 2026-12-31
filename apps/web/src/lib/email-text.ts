/** Makes typed text safe to put inside an HTML email. */
export const escapeHtml = (text: string): string =>
  text.replaceAll(/[&<>"']/gu, (character) => {
    switch (character) {
      case '"': {
        return "&quot;";
      }

      case "&": {
        return "&amp;";
      }

      case "'": {
        return "&#039;";
      }

      case "<": {
        return "&lt;";
      }

      case ">": {
        return "&gt;";
      }

      default: {
        return character;
      }
    }
  });

/**
 * The visitor's first name for an email's greeting, only when it looks like
 * a name: letters, apostrophes and hyphens, 30 characters at most. Anything
 * else (a link, a sentence) falls back to a plain "Hi", so the site never
 * mails a stranger's words to an address they typed in.
 */
export const greetingName = (name: string): string => {
  const first = name.trim().split(/\s+/u)[0] ?? "";

  return /^[\p{L}'-]{1,30}$/u.test(first) ? first : "";
};
