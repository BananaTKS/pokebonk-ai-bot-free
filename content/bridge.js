(() => {
  if (window.__pbBridgeInstalled) return;
  window.__pbBridgeInstalled = true;

  // Must match BUILD_TAG in page-hook.js: another bot extension in the page uses other channels.
  const CHANNEL_FROM_MAIN = "POKEBONK_COMPANION_FROM_MAIN:pokebonk-free";
  const CHANNEL_TO_MAIN = "POKEBONK_COMPANION_TO_MAIN:pokebonk-free";
  const pendingRequests = new Map();

  function postToMain(command, data) {
    window.postMessage(
      {
        source: CHANNEL_TO_MAIN,
        command,
        data
      },
      "*"
    );
  }


  async function pushStoredStateToMain() {
    try {
      const stored = await chrome.storage.local.get(["pbConfig", "pbCustomProfiles"]);
      const config = stored.pbConfig || null;
      if (globalThis.__pbI18n) globalThis.__pbI18n.lang = globalThis.__pbI18n.resolve(config?.lang);
      postToMain("SYNC_STATE", {
        config: stored.pbConfig || null,
        customProfiles: stored.pbCustomProfiles || {}
      });
    } catch {
      // Contexto recarregado
    }
  }

  // Escuta telemetria e respostas vindas do page-hook.js (MAIN world)
  window.addEventListener("message", (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== CHANNEL_FROM_MAIN) return;
    const { event, payload } = ev.data;

    if (event === "MAIN_READY") {
      pushStoredStateToMain();
      return;
    }

    if (event === "COMMAND_RESULT" && payload?.reqId) {
      const resolver = pendingRequests.get(payload.reqId);
      if (resolver) {
        pendingRequests.delete(payload.reqId);
        resolver(payload.result);
      }
      return;
    }

    if (event === "HOTKEY_TOGGLE") {
      chrome.runtime.sendMessage({
        type: "PB_TOGGLE_AUTOPLAY_FROM_HOTKEY",
        enabled: payload?.enabled
      }).catch(() => {});
      return;
    }

    if (event === "MANUAL_PLAYED") {
      chrome.runtime.sendMessage({ type: "PB_MANUAL_PLAYED", played: payload?.played, finished: payload?.finished === true }).catch(() => {});
      return;
    }

    if (event === "LEAGUE") {
      chrome.runtime.sendMessage({ type: "PB_LEAGUE_FROM_PAGE", payload }).catch(() => {});
      return;
    }

    if (event === "TELEMETRY") {
      chrome.runtime.sendMessage({
        type: "PB_TELEMETRY_FROM_PAGE",
        payload
      }).catch(() => {});
    }
  });

  // Another PokéBonk bot extension in this page (flag set by page-hook.js): tell our panel.
  setInterval(() => {
    try {
      if (document.documentElement.getAttribute("data-pb-dup") === "1") {
        chrome.runtime.sendMessage({ type: "PB_DUPLICATE_BOT" }).catch(() => {});
      }
    } catch {}
  }, 4000);

  // Repassa alterações de storage imediatamente para o motor no MAIN world
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.pbConfig || changes.pbCustomProfiles) {
      pushStoredStateToMain();
    }
  });

  // Recebe comandos diretos do Side Panel / Background e aguarda confirmação real do MAIN world
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "PB_BRIDGE_TO_MAIN") {
      const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const timer = setTimeout(() => {
        if (pendingRequests.has(reqId)) {
          pendingRequests.delete(reqId);
          sendResponse({ ok: false, reason: globalThis.__pbI18n?.t(globalThis.__pbI18n.lang, "Timed out waiting for the page to respond.", []) ?? "Timed out waiting for the page to respond." });
        }
      }, 2500);

      pendingRequests.set(reqId, (result) => {
        clearTimeout(timer);
        sendResponse(result || { ok: true });
      });

      postToMain(msg.command, { ...(msg.data || {}), reqId });
      return true;
    }
    return false;
  });

  pushStoredStateToMain();
})();
