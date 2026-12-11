// Loads the saved panel language before any other side panel module is evaluated, so
// strings built at module load time (pickers, builder) use the right language.
// Imported first by sidepanel.js. Not for the service worker (no top-level await there).
import { setLang } from "./i18n.js";

try {
  const { pbConfig } = await chrome.storage.local.get("pbConfig");
  setLang(pbConfig?.lang);
} catch {
  setLang(null);
}
