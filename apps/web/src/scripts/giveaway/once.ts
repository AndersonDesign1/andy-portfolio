/** One press, one request: data-once on a form is what its button says after. */
document.addEventListener("astro:page-load", () => {
  for (const form of document.querySelectorAll<HTMLFormElement>(
    "form[data-once]"
  )) {
    form.addEventListener("submit", () => {
      const button = form.querySelector("button");

      // The browser reads the form first, then the button rests.
      window.setTimeout(() => {
        if (button) {
          button.disabled = true;
          button.textContent = form.dataset.once ?? "";
        }
      }, 0);
    });
  }
});
