/**
 * Only while a look is being picked: a small bar to switch between the three
 * and play each again. Goes away with the two looks that aren't chosen.
 */

import { startFirstLight } from "./first-light";
import { startLastDigit } from "./last-digit";
import { startMidnight } from "./midnight";

const LOOKS = [
  { id: "digit", name: "The last digit", start: startLastDigit },
  { id: "light", name: "First light", start: startFirstLight },
  { id: "midnight", name: "Midnight", start: startMidnight },
] as const;

export const startCompare = (signal: AbortSignal) => {
  let show = new AbortController();
  signal.addEventListener("abort", () => show.abort());

  const bar = document.createElement("div");
  bar.className = "ny-bar";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "2027 looks");

  const play = (id: string) => {
    const look = LOOKS.find((item) => item.id === id) ?? LOOKS[0];
    show.abort();
    show = new AbortController();

    for (const button of bar.querySelectorAll<HTMLElement>("[data-look]")) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.look === look.id)
      );
    }

    bar.dataset.now = look.id;
    history.replaceState(history.state, "", `#${look.id}`);
    window.scrollTo({ behavior: "instant", top: 0 });
    void look.start(show.signal);
  };

  for (const { id, name } of LOOKS) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.look = id;
    button.textContent = name;
    button.addEventListener("click", () => play(id));
    bar.append(button);
  }

  const again = document.createElement("button");
  again.type = "button";
  again.textContent = "Play again";
  again.className = "again";
  again.addEventListener("click", () => play(bar.dataset.now ?? "digit"));
  bar.append(again);
  document.body.append(bar);
  document.documentElement.classList.add("ny-comparing");

  signal.addEventListener("abort", () => {
    bar.remove();
    document.documentElement.classList.remove("ny-comparing");
  });

  play(location.hash.slice(1));
};
