// Applies the saved panel theme before the page paints, so it never flashes the default colours.
(() => {
  try {
    const t = localStorage.getItem("pbTheme");
    if (t) document.documentElement.dataset.theme = t;
  } catch {}
})();
