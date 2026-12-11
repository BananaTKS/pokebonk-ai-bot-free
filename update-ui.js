// Update banner + "Check for updates" card in the side panel.
import { _t } from "./i18n.js";
import { UPDATE_SOURCE } from "./update-source.js";

const $ = (id) => document.getElementById(id);
let last = null;
let note = "";

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function openLink(url) {
  if (url) chrome.tabs.create({ url }).catch(() => window.open(url, "_blank", "noopener"));
}

function render() {
  const info = last;
  const banner = $("updateBanner");
  if (banner) {
    const show = info && (info.available || info.required);
    banner.classList.toggle("hidden", !show);
    banner.classList.toggle("upd-required", Boolean(info?.required));
    if (show) {
      const head = el("div", "upd-head");
      head.append(
        el("span", "upd-ico", info.required ? "⚠" : "⬆"),
        el("b", "", info.required ? _t("Update required") : _t("Update available: version {0}", info.latest))
      );
      const body = el(
        "p",
        "upd-text",
        info.required
          ? _t("This version is no longer supported. Automation is paused until you update.")
          : info.notes || _t("A newer version of the extension is ready.")
      );
      const how = el("details", "upd-how");
      const steps = el("ol");
      for (const s of [
        _t("Download the new version and unzip it over your current extension folder."),
        _t("Open chrome://extensions and press the reload button on this extension."),
        UPDATE_SOURCE.keepsLicense ? _t("Your license and settings are kept.") : _t("Your settings are kept.")
      ]) steps.append(el("li", "", s));
      how.append(el("summary", "", _t("How to update")), steps);
      const actions = el("div", "upd-actions");
      if (info.downloadUrl) {
        const b = el("button", "upd-btn", _t("Download"));
        b.type = "button";
        b.addEventListener("click", () => openLink(info.downloadUrl));
        actions.append(b);
      }
      banner.replaceChildren(head, body, how, actions);
    } else {
      banner.replaceChildren();
    }
  }
  const ver = $("updVersion");
  if (ver) ver.textContent = info?.current || chrome.runtime.getManifest().version;
  const st = $("updStatus");
  if (st) {
    st.className = "upd-status";
    if (note === "checking") st.textContent = _t("Checking…");
    else if (!info || !note) st.textContent = "";
    else if (info.error) (st.textContent = _t("Couldn't reach the update server. Try again later.")), st.classList.add("bad");
    else if (info.required) (st.textContent = _t("Update required")), st.classList.add("bad");
    else if (info.available) (st.textContent = _t("Version {0} is available.", info.latest)), st.classList.add("good");
    else (st.textContent = _t("You're up to date.")), st.classList.add("good");
  }
}

async function ask(force) {
  try {
    const res = await chrome.runtime.sendMessage({ type: "PB_UPDATE_CHECK", force });
    if (res?.ok) last = res.update;
  } catch {}
  render();
}

export function initUpdateUi() {
  const checkBtn = $("updCheckBtn");
  checkBtn?.addEventListener("click", async () => {
    checkBtn.disabled = true;
    note = "checking";
    render();
    await ask(true);
    note = "done";
    render();
    checkBtn.disabled = false;
  });
  chrome.storage.onChanged?.addListener((ch, area) => {
    if (area === "local" && ch.pbUpdate) ask(false);
  });
  // Re-render in the new language when the panel switches EN / 中文.
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  render();
  ask(false);
}
