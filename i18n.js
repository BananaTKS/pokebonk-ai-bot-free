// Language layer for extension pages and the service worker: English / Simplified Chinese.
import "./i18n-core.js";
import "./i18n-zh.js";

const core = globalThis.__pbI18n;
export const LANGS = core.LANGS;

let current = core.resolve(null);

export function setLang(lang) {
  current = core.resolve(lang);
  core.lang = current;
  if (typeof document !== "undefined") document.documentElement.lang = current;
  return current;
}
export const getLang = () => current;
export const isZh = () => current === "zh-CN";
export const locale = () => current;
export const detectLang = (saved) => core.resolve(saved);

/** UI string (English source). Placeholders {0}, {1}... are filled from the extra arguments. */
export const _t = (s, ...args) => core.t(current, s, args);
/** Free text from profiles.js data. */
export const _tp = (s) => core.tp(current, s);
/** Translate in a specific language (service worker messages). */
export const tIn = (lang, s, ...args) => core.t(core.resolve(lang), s, args);

// ---------------------------------------------------------------------------
// Static HTML: the page is written in English. Remember each original text node and
// title/placeholder/aria-label, then swap them for the current language.
// ---------------------------------------------------------------------------
const ATTRS = ["title", "placeholder", "aria-label"];
const textOrig = new WeakMap();
const attrOrig = new WeakMap();
const tracked = { text: [], attrs: [] };
let scanned = false;

function scan(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) =>
      n.parentElement && !n.parentElement.closest("script,style,[data-i18n-skip]") && n.nodeValue.trim()
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (textOrig.has(n)) continue;
    textOrig.set(n, n.nodeValue);
    tracked.text.push(n);
  }
  for (const el of root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(","))) {
    if (el.closest("[data-i18n-skip]") || attrOrig.has(el)) continue;
    const o = {};
    for (const a of ATTRS) if (el.hasAttribute(a)) o[a] = el.getAttribute(a);
    attrOrig.set(el, o);
    tracked.attrs.push(el);
  }
}

export function applyStatic(root = document.body) {
  if (!scanned) {
    scan(root);
    scanned = true;
  }
  for (const n of tracked.text) {
    const orig = textOrig.get(n);
    const key = orig.replace(/\s+/g, " ").trim();
    const tr = core.t(current, key, []);
    n.nodeValue = tr === key ? orig : orig.replace(orig.trim(), tr);
  }
  for (const el of tracked.attrs) {
    for (const [a, v] of Object.entries(attrOrig.get(el))) el.setAttribute(a, core.t(current, v, []));
  }
  document.documentElement.lang = current;
}
