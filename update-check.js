// Update check (background side). Asks where the newest version is published and
// remembers the answer in chrome.storage.local.pbUpdate. Chrome never updates a
// "Load unpacked" install by itself, so the side panel shows a banner instead.
import { UPDATE_SOURCE } from "./update-source.js";

export const UPDATE_KEY = "pbUpdate";
export const VERSION_RE = /^\d{1,5}(?:\.\d{1,5}){0,3}$/;
const AUTO_INTERVAL_MS = 6 * 60 * 60 * 1000; // automatic checks at most every 6 hours
const TIMEOUT_MS = 10_000;

// 1.10.0 > 1.9.3. Missing parts count as 0.
export function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export function currentVersion() {
  return chrome.runtime.getManifest().version;
}

function cleanVersion(v) {
  const s = typeof v === "string" ? v.trim().replace(/^v/i, "") : "";
  return VERSION_RE.test(s) ? s : null;
}

function cleanHttps(u) {
  try {
    const url = new URL(String(u || ""));
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

async function getJson(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { accept: "application/json", ...headers }, cache: "no-store", credentials: "omit", signal: ctrl.signal });
    if (res.status === 404) return null; // nothing published yet
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Returns { latest, minVersion, downloadUrl, notes } from the configured source.
async function fetchLatest() {
  if (UPDATE_SOURCE.type === "github") {
    const data = await getJson(`https://api.github.com/repos/${UPDATE_SOURCE.repo}/releases/latest`, { accept: "application/vnd.github+json" });
    if (!data) return { latest: null, minVersion: null, downloadUrl: null, notes: "" };
    return { latest: data.tag_name, minVersion: null, downloadUrl: data.html_url, notes: data.body || "" };
  }
  const data = await getJson(`${UPDATE_SOURCE.url}/api/v1/release`);
  const r = data?.release || {};
  return { latest: r.latest, minVersion: r.minVersion, downloadUrl: r.downloadUrl, notes: r.notes || "" };
}

// Adds the fields that depend on the installed version, so they stay right after an update.
export function describeUpdate(stored) {
  const current = currentVersion();
  const s = stored || {};
  const latest = cleanVersion(s.latest);
  const minVersion = cleanVersion(s.minVersion);
  return {
    current,
    latest,
    downloadUrl: s.downloadUrl || null,
    notes: s.notes || "",
    checkedAt: s.checkedAt || 0,
    error: s.error || null,
    available: Boolean(latest && compareVersions(latest, current) > 0),
    required: Boolean(minVersion && compareVersions(current, minVersion) < 0)
  };
}

export async function readUpdate() {
  const got = await chrome.storage.local.get(UPDATE_KEY);
  return describeUpdate(got[UPDATE_KEY]);
}

let inflight = null;
export function checkForUpdate({ force = false } = {}) {
  if (inflight) return inflight;
  inflight = (async () => {
    const prev = (await chrome.storage.local.get(UPDATE_KEY))[UPDATE_KEY] || null;
    if (!force && prev?.checkedAt && Date.now() - prev.checkedAt < AUTO_INTERVAL_MS) return describeUpdate(prev);
    let next;
    try {
      const r = await fetchLatest();
      next = {
        latest: cleanVersion(r.latest),
        minVersion: cleanVersion(r.minVersion),
        downloadUrl: cleanHttps(r.downloadUrl),
        notes: String(r.notes || "").trim().slice(0, 600),
        checkedAt: Date.now(),
        error: null
      };
    } catch {
      // Keep what we knew (a minimum version can't be dodged by going offline).
      next = { ...(prev || {}), checkedAt: Date.now(), error: "unreachable" };
    }
    await chrome.storage.local.set({ [UPDATE_KEY]: next });
    return describeUpdate(next);
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
