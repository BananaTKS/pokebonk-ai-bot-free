// Applies the saved panel theme (default: Ruby) before the page paints, so it never flashes.
(() => {
  try {
    document.documentElement.dataset.theme = localStorage.getItem("pbTheme") || "red";
  } catch {}
})();
