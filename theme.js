// Panel themes: Pokédex Red (default), Sapphire, Emerald, Midnight Neon.
// Internal ids: red, classic (Sapphire, the original blue palette), emerald, neon.
// Colours live in themes.css; this file switches them and the matching icon.
export const THEMES = ["red", "classic", "emerald", "neon"];
export const DEFAULT_THEME = "red";

export function normTheme(t) {
  return THEMES.includes(t) ? t : DEFAULT_THEME;
}

function iconFile(theme, size) {
  return theme === DEFAULT_THEME ? `icons/icon${size}.png` : `icons/themes/${theme}-${size}.png`;
}

// For chrome.action.setIcon (background) — paths are relative to the extension root.
export function iconPaths(theme) {
  const t = normTheme(theme);
  return { 16: iconFile(t, 16), 32: iconFile(t, 32), 48: iconFile(t, 48), 128: iconFile(t, 128) };
}

export function applyTheme(theme) {
  const t = normTheme(theme);
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem("pbTheme", t);
  } catch {}
  const img = document.querySelector(".brand-icon");
  if (img) img.src = iconFile(t, 48);
  for (const item of document.querySelectorAll("#themeMenu [data-theme]")) {
    item.setAttribute("aria-checked", String(item.dataset.theme === t));
  }
  return t;
}

// The header menu: a swatch button that opens a list of the four themes.
export function initThemePicker({ onPick }) {
  const btn = document.getElementById("themeBtn");
  const menu = document.getElementById("themeMenu");
  if (!btn || !menu) return;
  const items = () => [...menu.querySelectorAll("[data-theme]")];
  const open = (on) => {
    menu.classList.toggle("hidden", !on);
    btn.setAttribute("aria-expanded", String(on));
    if (on) (items().find((i) => i.getAttribute("aria-checked") === "true") || items()[0])?.focus();
  };
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    open(menu.classList.contains("hidden"));
  });
  for (const item of items()) {
    item.addEventListener("click", () => {
      open(false);
      btn.focus();
      onPick(normTheme(item.dataset.theme));
    });
  }
  menu.addEventListener("keydown", (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      list[(i + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length]?.focus();
    } else if (e.key === "Escape") {
      open(false);
      btn.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (!menu.classList.contains("hidden") && !menu.contains(e.target)) open(false);
  });
}
