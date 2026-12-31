import { DATES, WORDS } from "@/data/giveaway";

const TEXT = `${WORDS.name}: Anderson is building free websites for small businesses. Entries are open ${DATES}.`;

/** The phone's own share sheet where there is one; otherwise copies the link. */
const share = async (label: HTMLElement) => {
  const url = new URL("/giveaway", location.origin).href;
  const data = { text: TEXT, url };

  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
    } catch {
      // They closed the share sheet.
    }

    return;
  }

  try {
    await navigator.clipboard.writeText(url);
    label.textContent = "Link copied";
  } catch {
    label.textContent = url;
  }

  window.setTimeout(() => {
    label.textContent = "Share this";
  }, 4000);
};

document.addEventListener("astro:page-load", () => {
  const button = document.querySelector<HTMLElement>("[data-give-share]");
  const label = button?.querySelector<HTMLElement>("[data-give-share-label]");

  if (button && label) {
    button.addEventListener("click", () => {
      void share(label);
    });
  }
});
