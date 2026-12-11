// Pokebonk AI Bot (Free): side panel.
// The free build has one feature: in-run Auto-Play (the AI plays a run you start yourself).
// Auto run, League, tasks, Lab, scheduled runs, tuning, profiles and settings sharing are Pro only
// and are not part of this build (background.js keeps their switches off).
import "./lang-init.js";
import { _t, _tp, applyStatic, getLang, setLang, locale, detectLang } from "./i18n.js";
import { applyTheme, initThemePicker, normTheme } from "./theme.js";
import { initUpdateUi } from "./update-ui.js";
import { DEFAULT_CONFIG } from "./profiles/profiles.js";

// Where the "Get Pro" button on the Pro page points. Leave empty to hide the button.
const PRO_URL = "";

let appConfig = structuredClone(DEFAULT_CONFIG);
let lastTelemetry = null;

const $ = (id) => document.getElementById(id);
const connBadge = $("connBadge");
const toggleAutoBtn = $("toggleAutoBtn");
const hmEnabled = $("hmEnabled");
const hmMin = $("hmMin");
const hmMax = $("hmMax");

const MODE_LABEL_EN = { standard: "Classic", endless: "Survival", mutation: "Mutation", expedition: "Expedition", menu: "Menu" };
const modeLabel = (m) => _t(MODE_LABEL_EN[m] || m);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString(locale());
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

async function saveConfig(partial = {}) {
  appConfig = { ...appConfig, ...partial };
  await chrome.storage.local.set({ pbConfig: appConfig });
  renderAutoButton();
}

// ---------------- Tabs ----------------
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab)?.classList.add("active");
  });
});

// ---------------- Auto-Play switch (top) ----------------
function renderAutoButton() {
  const on = appConfig.autoPlayEnabled !== false;
  toggleAutoBtn.classList.toggle("on", on);
  toggleAutoBtn.classList.toggle("off", !on);
  toggleAutoBtn.setAttribute("aria-checked", String(on));
  $("toggleAutoLabel").textContent = _t("Auto-Play");
  $("toggleAutoSub").textContent = on ? _t("On: the AI plays your run") : _t("Off: you play yourself");
}

toggleAutoBtn.addEventListener("click", () => {
  saveConfig({ autoPlayEnabled: appConfig.autoPlayEnabled === false });
});

// ---------------- Human pace ----------------
function getHumanizeCfg() {
  return { enabled: true, minMs: 2000, maxMs: 3000, ...(appConfig.humanize || {}) };
}

function populateHumanizeInputs() {
  const h = getHumanizeCfg();
  hmEnabled.checked = h.enabled !== false;
  hmMin.value = String(Math.round((h.minMs / 1000) * 10) / 10);
  hmMax.value = String(Math.round((h.maxMs / 1000) * 10) / 10);
  hmMin.disabled = hmMax.disabled = h.enabled === false;
}

function saveHumanize() {
  let min = Math.max(0, Math.min(15, Number(hmMin.value) || 0));
  let max = Math.max(0, Math.min(15, Number(hmMax.value) || 0));
  if (max < min) [min, max] = [max, min];
  saveConfig({ humanize: { enabled: hmEnabled.checked, minMs: Math.round(min * 1000), maxMs: Math.round(max * 1000) } }).then(
    populateHumanizeInputs
  );
}
for (const x of [hmEnabled, hmMin, hmMax]) x.addEventListener("change", saveHumanize);

// ---------------- Overview ----------------
function renderConnBadge(t) {
  if (!t || !t.connected) {
    connBadge.className = "badge badge-offline";
    connBadge.textContent = _t("Disconnected");
  } else if (!t.inRun) {
    connBadge.className = "badge badge-menu";
    connBadge.textContent = _t("In Main Menu");
  } else {
    connBadge.className = "badge badge-online";
    connBadge.textContent = _t("In Run · {0}", t.sanctuary ? _t("Sanctuary") : _t("Zone {0}", t.stage));
  }
}

function renderOverview() {
  const t = lastTelemetry;
  const inRun = Boolean(t?.inRun);
  const mode = inRun ? t.modeCtx?.mode || "standard" : "menu";
  const ovMode = $("ovMode");
  ovMode.className = `mode-chip mode-${mode}`;
  ovMode.textContent = inRun && t.modeCtx?.mutation ? _t("Mutation · {0}", t.modeCtx.mutation) : modeLabel(mode);

  const action = inRun ? t.runAction : null;
  $("ovTimer").textContent = inRun ? (t.exp ? formatTime(t.exp.time) : formatTime(t.stageTime)) : "";
  $("ovDoing").textContent = !t?.connected
    ? _t("Open pokebonk.com to connect…")
    : inRun
      ? t.objective || _t("In run")
      : _t("Start a run in the game");
  $("ovWhy").textContent = action?.why ? _t("Why: {0}", action.why) : "";

  const notes = $("ovNotes");
  notes.replaceChildren();
  for (const n of inRun ? t.modeCtx?.notes || [] : []) notes.append(el("span", null, n));

  if (inRun) {
    $("ovMonName").textContent = _tp(t.activeProfileName) || `#${t.speciesId}`;
    $("ovLevel").textContent = `${_t("Lv")} ${t.level}`;
    const hpPct = (t.hp / Math.max(1, t.maxHp)) * 100;
    $("ovHpBar").style.width = `${Math.max(0, Math.min(100, hpPct))}%`;
    $("ovHpText").textContent = `${t.hp}/${t.maxHp}`;
    $("ovZone").textContent = t.exp ? _t("Flight {0}/6", t.exp.win + 1) : t.sanctuary ? _t("Sanctuary") : `Z${t.stage || 1}`;
    $("ovGold").textContent = `${fmtNum(t.gold)} ₽`;
    $("ovUlt").textContent = t.ultReady ? _t("Ready") : `${t.ultCharge}%`;
    if (t.exp) {
      $("ovExtraLbl").textContent = _t("Bag");
      $("ovExtra").textContent = t.exp.bagFree != null ? `${12 - t.exp.bagFree}/12` : "—";
    } else {
      $("ovExtraLbl").textContent = _t("Map");
      $("ovExtra").textContent = _t("{0}A · {1}C", t.mapCounts?.altarsLeft ?? 0, t.mapCounts?.chestsLeft ?? 0);
    }
  } else {
    $("ovMonName").textContent = "—";
    $("ovLevel").textContent = _t("Menu");
    $("ovHpBar").style.width = "0%";
    $("ovHpText").textContent = "—";
    for (const id of ["ovZone", "ovGold", "ovUlt", "ovExtra"]) $(id).textContent = "—";
  }
  $("ovMonWhy").textContent = "";
  $("ovDecision").textContent = t?.lastDecision ? _t("Last decision: {0}", t.lastDecision) : "—";
}

function renderTelemetry(t) {
  lastTelemetry = t;
  renderConnBadge(t);
  try {
    renderOverview();
  } catch (err) {
    console.warn("[PokéBonk] overview:", err);
  }
}

// ---------------- Pro page ----------------
function renderProLink() {
  const a = $("proLink");
  a.classList.toggle("hidden", !PRO_URL);
  if (PRO_URL) a.href = PRO_URL;
}

// ---------------- Language (EN / 中文), switched in place ----------------
const langButtons = document.querySelectorAll("#langSw button");

function applyLanguage(lang) {
  setLang(lang);
  applyStatic();
  langButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === getLang())));
  renderAutoButton();
  renderTelemetry(lastTelemetry);
}

langButtons.forEach((b) => {
  b.setAttribute("aria-pressed", String(b.dataset.lang === getLang()));
  b.addEventListener("click", () => {
    if (b.dataset.lang === getLang()) return;
    appConfig = { ...appConfig, lang: b.dataset.lang };
    applyLanguage(appConfig.lang);
    chrome.storage.local.set({ pbConfig: appConfig }).catch(() => {});
  });
});

// ---------------- Messages and start-up ----------------
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "PB_TELEMETRY_UPDATE") {
    renderTelemetry(msg.payload);
  } else if (msg?.type === "PB_CONFIG_SYNCED") {
    if (msg.config) appConfig = msg.config;
    if (msg.config?.lang && detectLang(msg.config.lang) !== getLang()) applyLanguage(msg.config.lang);
    renderAutoButton();
    populateHumanizeInputs();
  }
});

async function init() {
  applyStatic();
  renderProLink();
  const res = await chrome.runtime.sendMessage({ type: "PB_GET_INIT_STATE" }).catch((err) => {
    console.warn("[PokéBonk] Initialization failed:", err);
    return null;
  });
  if (res?.ok) {
    appConfig = res.config || appConfig;
    if (appConfig.lang !== getLang()) {
      appConfig = { ...appConfig, lang: getLang() };
      chrome.storage.local.set({ pbConfig: appConfig }).catch(() => {});
    }
  }
  renderAutoButton();
  populateHumanizeInputs();
  renderTelemetry(res?.telemetry || null);
}

init();

// ---------------- Theme (Ruby / Sapphire / Emerald / Midnight Neon) ----------------
initThemePicker({
  onPick: (theme) => {
    appConfig = { ...appConfig, theme };
    applyTheme(theme);
    chrome.storage.local.set({ pbConfig: appConfig }).catch(() => {});
  }
});
chrome.storage.local
  .get("pbConfig")
  .then(({ pbConfig }) => applyTheme(pbConfig?.theme))
  .catch(() => applyTheme(null));
chrome.storage.onChanged?.addListener((changes, area) => {
  const t = changes.pbConfig?.newValue?.theme;
  if (area === "local" && t && normTheme(t) !== document.documentElement.dataset.theme) applyTheme(t);
});

// ---------------- Update check (banner + Settings card) ----------------
initUpdateUi();

// Another PokéBonk bot extension is enabled in this browser: both inject into the game and
// the last one loaded disables the other, so menus and runs stop being detected.
async function renderDupBanner() {
  const box = document.getElementById("dupBanner");
  if (!box) return;
  const { pbDuplicateAt } = await chrome.storage.local.get("pbDuplicateAt");
  const on = Number(pbDuplicateAt) > Date.now() - 15000;
  box.classList.toggle("hidden", !on);
  if (on) {
    box.replaceChildren(
      Object.assign(document.createElement("strong"), { textContent: _t("Another PokéBonk bot extension is enabled in this browser.") }),
      document.createTextNode(" " + _t("Turn off the other one on the extensions page, then reload the game. Two copies stop each other from working."))
    );
  }
}
renderDupBanner();
setInterval(renderDupBanner, 5000);
chrome.storage.onChanged.addListener((c, area) => {
  if (area === "local" && c.pbDuplicateAt) renderDupBanner();
});
new MutationObserver(renderDupBanner).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

// Version next to the title (from manifest.json), so users can tell which build they run.
{
  const v = document.getElementById("appVersion");
  if (v) v.textContent = "v" + chrome.runtime.getManifest().version;
}
