/**
 * The homepage headline and a greeting that takes its place. The real
 * headline stays in the page for screen readers. The styles are the ones
 * "first snow" uses in site.css.
 */

export interface Headline {
  greeting: HTMLElement;
  line: HTMLElement;
  /** Changes the greeting. Each word gets its own line if that fits bigger. */
  say: (text: string) => void;
  show: (greeting: boolean) => void;
}

const pixels = (value: string) => Number(value.replace("px", ""));

export const splitHeadline = (
  title: HTMLElement,
  signal: AbortSignal
): Headline => {
  const original = [...title.childNodes];
  const line = document.createElement("span");
  line.className = "snow-line";
  line.append(...original);

  const greeting = document.createElement("span");
  greeting.className = "snow-greeting";
  greeting.setAttribute("aria-hidden", "true");
  title.classList.add("snow-title");
  title.append(line, greeting);

  /** As big as the headline's space allows, on one line or two. */
  const fit = () => {
    const base = pixels(getComputedStyle(title).fontSize);
    const { offsetHeight: height, offsetWidth: width } = title;
    greeting.style.fontSize = `${base}px`;

    const scaleWith = (twoLines: boolean) => {
      greeting.classList.toggle("two-lines", twoLines);

      return Math.min(
        width / greeting.offsetWidth,
        height / greeting.offsetHeight
      );
    };

    const one = scaleWith(false);
    const two = scaleWith(true);
    greeting.classList.toggle("two-lines", two > one);
    greeting.style.fontSize = `${base * Math.max(one, two) * 0.98}px`;
  };

  let laidAt = window.innerWidth;

  window.addEventListener(
    "resize",
    () => {
      if (window.innerWidth !== laidAt) {
        laidAt = window.innerWidth;
        fit();
      }
    },
    { signal }
  );

  signal.addEventListener("abort", () => {
    title.classList.remove("snow-title", "greeted");
    title.replaceChildren(...original);
  });

  return {
    greeting,
    line,
    say: (text) => {
      greeting.replaceChildren(
        ...text.split(" ").flatMap((word) => {
          const part = document.createElement("span");
          part.textContent = word;

          return [part, " "];
        })
      );
      fit();
    },
    show: (shown) => {
      title.classList.toggle("greeted", shown);
    },
  };
};
