/**
 * The first Enter button asks people to read the page before the form opens.
 * Without this script, or in a new tab, the button is a plain link to the form.
 */
document.addEventListener("astro:page-load", () => {
  const enter = document.querySelector<HTMLElement>("[data-read-first]");
  const dialog = document.querySelector<HTMLDialogElement>("[data-first]");

  if (!enter || !dialog) {
    return;
  }

  enter.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    dialog.showModal();
  });

  dialog.addEventListener("click", (event) => {
    const { target } = event;

    // The dialog's own box is the target only when the click missed its content.
    if (
      target === dialog ||
      (target instanceof Element && target.closest("[data-first-close]"))
    ) {
      dialog.close();
    }
  });

  dialog.querySelector("[data-first-read]")?.addEventListener("click", () => {
    dialog.close();
    const terms = document.querySelector<HTMLElement>("#give-terms");
    terms?.focus({ preventScroll: true });

    terms?.closest("section")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  });
});
