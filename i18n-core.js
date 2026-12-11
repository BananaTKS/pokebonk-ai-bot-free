// Translation core shared by every context (side panel, service worker, content scripts).
// Plain script (no import/export) so it can be listed in manifest content_scripts and also
// imported for side effects by ES modules. English is the source language: every UI string
// is written in English and looked up in the Simplified Chinese dictionary (i18n-zh.js).
// Game terms in that dictionary follow pokebonk.com's own official Simplified Chinese text.
(function (g) {
  if (g.__pbI18n && g.__pbI18n.core) return;
  const LANGS = [
    { id: "en-US", short: "EN", name: "English" },
    { id: "zh-CN", short: "中文", name: "简体中文" }
  ];
  const norm = (lang) => (lang === "zh-CN" ? "zh-CN" : lang === "en-US" ? "en-US" : null);
  const detect = () => {
    const list = (g.navigator && (g.navigator.languages?.length ? g.navigator.languages : [g.navigator.language])) || [];
    // First supported language in the browser's preference order wins (same rule as the game).
    for (const l of list) {
      const v = String(l || "").toLowerCase();
      if (v === "en" || v.startsWith("en-")) return "en-US";
      if (v === "zh" || v.startsWith("zh-")) return "zh-CN";
    }
    return "en-US";
  };
  const resolve = (lang) => norm(lang) || detect();
  const dict = () => g.__pbZh || { strings: {}, fragments: [] };
  const fill = (s, args) =>
    args && args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (Number(i) < args.length ? String(args[i]) : m)) : s;

  // Exact UI string: English key -> Chinese, with {0} {1} placeholders.
  // Keys may carry a context prefix ("@type:Normal" vs "Normal") like the game's own
  // dictionary; an untranslated "@ctx:text" key shows just "text".
  function t(lang, s, args) {
    if (typeof s !== "string") return s;
    let out = lang === "zh-CN" ? dict().strings[s] ?? s : s;
    if (out === s && s.charCodeAt(0) === 64) {
      const i = s.indexOf(":");
      if (i > 1) out = s.slice(i + 1);
    }
    return fill(out, args);
  }

  // Free text from profiles (move sources, steps, notes...): exact match first, then
  // known fragments and official Pokémon / move names, longest first.
  function tp(lang, s) {
    if (typeof s !== "string" || !s || lang !== "zh-CN") return s;
    const d = dict();
    if (d.strings[s] != null) return d.strings[s];
    let out = s;
    for (const [en, zh] of d.fragments) if (out.includes(en)) out = out.split(en).join(zh);
    return out;
  }

  const api = (g.__pbI18n = g.__pbI18n || {});
  Object.assign(api, { core: true, LANGS, resolve, detect, t, tp, lang: api.lang || "en-US" });
})(globalThis);
