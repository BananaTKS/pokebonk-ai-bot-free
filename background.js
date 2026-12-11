import { BUILTIN_PROFILES, DEFAULT_CONFIG } from "./profiles/profiles.js";
import { tIn } from "./i18n.js";
import { iconPaths, normTheme } from "./theme.js";
import { checkForUpdate, readUpdate } from "./update-check.js";

// Abre o painel lateral automaticamente ao clicar no ícone da extensão
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.warn("[PokéBonk Companion] setPanelBehavior:", err));

async function ensureDefaults() {
  const stored = await chrome.storage.local.get(["pbConfig", "pbCustomProfiles"]);
  const updates = {};
  if (!stored.pbConfig) {
    updates.pbConfig = DEFAULT_CONFIG;
  } else if ((stored.pbConfig.strategyVersion || 1) < DEFAULT_CONFIG.strategyVersion) {
    // Migra os limites antigos (Z1=8 / 210s) para a nova regra segura de Guardiões (v2)
    updates.pbConfig = {
      ...DEFAULT_CONFIG,
      autoPlayEnabled: Boolean(stored.pbConfig.autoPlayEnabled),
      activeProfileId: stored.pbConfig.activeProfileId || DEFAULT_CONFIG.activeProfileId,
      autoDetectPokemon: stored.pbConfig.autoDetectPokemon ?? DEFAULT_CONFIG.autoDetectPokemon,
      slotOverride: stored.pbConfig.slotOverride || DEFAULT_CONFIG.slotOverride,
      vitaminFiveMode: stored.pbConfig.vitaminFiveMode || DEFAULT_CONFIG.vitaminFiveMode,
      strategyVersion: DEFAULT_CONFIG.strategyVersion,
      classicStrategy: {
        ...DEFAULT_CONFIG.classicStrategy
      }
    };
  } else {
    updates.pbConfig = {
      ...DEFAULT_CONFIG,
      ...stored.pbConfig,
      classicStrategy: {
        ...DEFAULT_CONFIG.classicStrategy,
        ...(stored.pbConfig.classicStrategy || {})
      }
    };
  }
  // v1.2: o botão do topo passou a ser o AUTO PARTIDA; jogar dentro da partida fica ligado por padrão
  if ((updates.pbConfig.controlsVersion || 1) < 2 || (stored.pbConfig && (stored.pbConfig.controlsVersion || 1) < 2)) {
    updates.pbConfig = { ...updates.pbConfig, autoPlayEnabled: true, controlsVersion: 2 };
  }
  if (!stored.pbCustomProfiles) {
    updates.pbCustomProfiles = {};
  }
  // FREE build: the paid automation is removed and has no UI. Force it off on every load so a
  // leftover storage value can never enable League/Auto-Run, scheduled manual runs or the Lab.
  // What stays: in-run play (the bot plays a run you start yourself), with auto-detected profiles.
  // autoPlayEnabled is the free feature's own on/off, so it is NOT forced here (respects the user).
  updates.pbConfig = {
    ...updates.pbConfig,
    autoDetectPokemon: true,
    lab: { ...(updates.pbConfig.lab || {}), enabled: false, claimQuests: false },
    league: {
      ...(updates.pbConfig.league || {}),
      autoRun: false,
      autoClaim: false,
      autoReroll: false,
      eventFarm: false,
      manual: { ...((updates.pbConfig.league || {}).manual || {}), enabled: false }
    }
  };
  await chrome.storage.local.set(updates);
  return {
    config: updates.pbConfig,
    customProfiles: updates.pbCustomProfiles || stored.pbCustomProfiles || {}
  };
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureDefaults();
  await injectIntoOpenPokebonkTabs();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureDefaults();
});

async function findPokebonkTabs() {
  try {
    return await chrome.tabs.query({
      url: ["https://pokebonk.com/*", "https://*.pokebonk.com/*"]
    });
  } catch {
    return [];
  }
}

async function injectIntoOpenPokebonkTabs() {
  const tabs = await findPokebonkTabs();
  for (const tab of tabs) {
    if (!tab.id) continue;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content/page-hook.js", "content/league.js"],
        world: "MAIN"
      });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content/bridge.js"],
        world: "ISOLATED"
      });
    } catch {
      // Ignora se a aba ainda estiver carregando
    }
  }
}

let latestTelemetry = null;
let latestLeague = null;
let latestTabId = null;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return false;

  if (msg.type === "PB_DUPLICATE_BOT") {
    chrome.storage.local.set({ pbDuplicateAt: Date.now() }).catch(() => {});
    return false;
  }

  if (msg.type === "PB_TELEMETRY_FROM_PAGE") {
    latestTelemetry = msg.payload;
    if (sender.tab?.id) latestTabId = sender.tab.id;
    chrome.runtime.sendMessage({
      type: "PB_TELEMETRY_UPDATE",
      payload: latestTelemetry,
      tabId: latestTabId
    }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "PB_LEAGUE_FROM_PAGE") {
    latestLeague = msg.payload;
    if (sender.tab?.id) latestTabId = sender.tab.id;
    chrome.runtime.sendMessage({ type: "PB_LEAGUE_UPDATE", payload: latestLeague }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "PB_UPDATE_CHECK") {
    // Only the extension's own pages (side panel) may trigger network checks.
    if (sender?.id !== chrome.runtime.id || sender.tab) return false;
    checkForUpdate({ force: msg.force === true })
      .catch(() => readUpdate())
      .then((update) => sendResponse({ ok: true, update }));
    return true;
  }

  if (msg.type === "PB_GET_INIT_STATE") {
    (async () => {
      const { config, customProfiles } = await ensureDefaults();
      const tabs = await findPokebonkTabs();
      if (tabs.length && !latestTelemetry) {
        await injectIntoOpenPokebonkTabs();
      }
      sendResponse({
        ok: true,
        config,
        builtinProfiles: BUILTIN_PROFILES,
        customProfiles,
        telemetry: latestTelemetry,
        league: latestLeague,
        hasPokebonkTab: tabs.length > 0
      });
    })();
    return true;
  }

  if (msg.type === "PB_FORWARD_TO_GAME") {
    (async () => {
      const tabs = await findPokebonkTabs();
      const targetId = latestTabId && tabs.some((t) => t.id === latestTabId)
        ? latestTabId
        : tabs[0]?.id;

      if (!targetId) {
        const { pbConfig } = await chrome.storage.local.get("pbConfig");
        sendResponse({ ok: false, error: tIn(pbConfig?.lang, "No PokéBonk tab open in the browser.") });
        return;
      }
      try {
        const res = await chrome.tabs.sendMessage(targetId, {
          type: "PB_BRIDGE_TO_MAIN",
          command: msg.command,
          data: msg.data
        });
        sendResponse({ ok: true, res });
      } catch {
        await injectIntoOpenPokebonkTabs();
        try {
          const res = await chrome.tabs.sendMessage(targetId, {
            type: "PB_BRIDGE_TO_MAIN",
            command: msg.command,
            data: msg.data
          });
          sendResponse({ ok: true, res });
        } catch (err2) {
          sendResponse({ ok: false, error: String(err2?.message || err2) });
        }
      }
    })();
    return true;
  }

  // Partida manual iniciada pelo motor: salva quantas já foram jogadas
  if (msg.type === "PB_MANUAL_PLAYED") {
    (async () => {
      const { config, customProfiles } = await ensureDefaults();
      const lg = config.league || {};
      const played = Math.max(0, Math.floor(Number(msg.played) || 0));
      const manual = { ...(lg.manual || {}), played };
      if (msg.finished === true) manual.enabled = false; // terminou a contagem: desliga a opção
      const next = { ...config, league: { ...lg, manual } };
      await chrome.storage.local.set({ pbConfig: next });
      chrome.runtime.sendMessage({ type: "PB_CONFIG_SYNCED", config: next, customProfiles }).catch(() => {});
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === "PB_TOGGLE_AUTOPLAY_FROM_HOTKEY") {
    (async () => {
      const { config, customProfiles } = await ensureDefaults();
      const next = { ...config, autoPlayEnabled: Boolean(msg.enabled) };
      await chrome.storage.local.set({ pbConfig: next });
      chrome.runtime.sendMessage({
        type: "PB_CONFIG_SYNCED",
        config: next,
        customProfiles
      }).catch(() => {});
      sendResponse({ ok: true, config: next });
    })();
    return true;
  }

  return false;
});

// ---------------- Toolbar icon follows the panel theme ----------------
let actionIconTheme = null;
function applyActionIcon(theme) {
  const t = normTheme(theme);
  if (t === actionIconTheme) return;
  actionIconTheme = t;
  chrome.action.setIcon({ path: iconPaths(t) }).catch((err) => console.warn("[PokéBonk] setIcon:", err));
}
chrome.storage.local
  .get("pbConfig")
  .then(({ pbConfig }) => applyActionIcon(pbConfig?.theme))
  .catch(() => {});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.pbConfig) applyActionIcon(changes.pbConfig.newValue?.theme);
});

// ---------------- Update check on browser start (throttled to every 6 hours) ----------------
checkForUpdate().catch(() => {});
