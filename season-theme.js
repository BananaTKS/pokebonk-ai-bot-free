(() => {
  const XMAS_END = new Date(2027, 0, 1, 0, 0, 0).getTime();
  function applySeasonTheme() {
    document.documentElement.classList.toggle("xmas", Date.now() < XMAS_END);
  }
  applySeasonTheme();
  if (Date.now() < XMAS_END) {
    const t = setInterval(() => {
      applySeasonTheme();
      if (Date.now() >= XMAS_END) clearInterval(t);
    }, 10 * 60 * 1000);
  }
})();
