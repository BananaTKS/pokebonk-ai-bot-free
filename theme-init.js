// Applies the saved panel theme (default: Pokédex Red) before the page paints, so it never flashes.
(() => {
  try {
    document.documentElement.dataset.theme = localStorage.getItem("pbTheme") || "red";
  } catch {}
})();
