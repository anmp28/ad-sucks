/* Ad Sucks - Creado por Ancor */

const RULESET_ID = 'ruleset_1';
const STORAGE_ENABLED_KEY = 'adSucksEnabled';
const STORAGE_ALLOWLIST_KEY = 'adSucksAllowlist';
const SESSION_COUNTS_KEY = 'adSucksTabCounts';
const ALLOW_RULE_BASE_ID = 10001;

const ALLOW_RESOURCE_TYPES = [
  'script',
  'image',
  'sub_frame',
  'xmlhttprequest',
  'ping',
  'media',
  'websocket',
  'stylesheet',
  'font',
  'other'
];

const memoryCounts = new Map();

function normalizeHost(raw) {
  if (!raw || typeof raw !== 'string') {
    return '';
  }
  const cleaned = raw.trim().toLowerCase().replace(/^www\./, '');
  if (!cleaned || cleaned.includes(' ') || !cleaned.includes('.')) {
    return cleaned === 'localhost' ? 'localhost' : '';
  }
  return cleaned;
}

function extractHost(url) {
  try {
    const parsed = new URL(url);
    if (!/^https?:$/i.test(parsed.protocol)) {
      return '';
    }
    return normalizeHost(parsed.hostname);
  } catch {
    return '';
  }
}

function formatBadgeCount(count) {
  if (!count || count <= 0) {
    return '';
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return count > 99 ? '99+' : String(count);
}

async function getStoredState() {
  const data = await chrome.storage.local.get({
    [STORAGE_ENABLED_KEY]: true,
    [STORAGE_ALLOWLIST_KEY]: []
  });
  const enabled = typeof data[STORAGE_ENABLED_KEY] === 'boolean' ? data[STORAGE_ENABLED_KEY] : true;
  const allowlist = Array.isArray(data[STORAGE_ALLOWLIST_KEY])
    ? [...new Set(data[STORAGE_ALLOWLIST_KEY].map(normalizeHost).filter(Boolean))]
    : [];
  return { enabled, allowlist };
}

async function loadTabCounts() {
  if (!chrome.storage.session) {
    return memoryCounts;
  }
  try {
    const data = await chrome.storage.session.get({ [SESSION_COUNTS_KEY]: {} });
    const raw = data[SESSION_COUNTS_KEY] || {};
    memoryCounts.clear();
    for (const [key, value] of Object.entries(raw)) {
      const id = Number(key);
      if (Number.isInteger(id) && typeof value === 'number' && value > 0) {
        memoryCounts.set(id, value);
      }
    }
  } catch {
    // Fallback to in-memory map.
  }
  return memoryCounts;
}

async function persistTabCounts() {
  if (!chrome.storage.session) {
    return;
  }
  const obj = {};
  for (const [id, count] of memoryCounts.entries()) {
    if (count > 0) {
      obj[String(id)] = count;
    }
  }
  try {
    await chrome.storage.session.set({ [SESSION_COUNTS_KEY]: obj });
  } catch {
    // Ignore session storage errors.
  }
}

async function applyRulesetState(enabled) {
  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: enabled ? [RULESET_ID] : [],
    disableRulesetIds: enabled ? [] : [RULESET_ID]
  });
}

async function syncAllowlistDynamicRules(allowlist) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing
    .filter((rule) => rule.id >= ALLOW_RULE_BASE_ID)
    .map((rule) => rule.id);

  const addRules = allowlist.map((domain, index) => ({
    id: ALLOW_RULE_BASE_ID + index,
    priority: 100,
    action: { type: 'allow' },
    condition: {
      initiatorDomains: [domain],
      resourceTypes: ALLOW_RESOURCE_TYPES
    }
  }));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules
  });
}

async function updateTabBadge(tabId, url) {
  if (typeof tabId !== 'number' || tabId < 0) {
    return;
  }
  const { enabled, allowlist } = await getStoredState();
  let host = '';
  if (url) {
    host = extractHost(url);
  } else {
    try {
      const tab = await chrome.tabs.get(tabId);
      host = extractHost(tab.url || '');
    } catch {
      return;
    }
  }

  const isWhitelisted = Boolean(host) && allowlist.includes(host);
  const count = memoryCounts.get(tabId) || 0;

  try {
    if (!enabled) {
      await chrome.action.setBadgeText({ tabId, text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#4b5059' });
      await chrome.action.setBadgeTextColor({ tabId, color: '#e6e8ec' });
    } else if (isWhitelisted) {
      await chrome.action.setBadgeText({ tabId, text: 'II' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#5c6472' });
      await chrome.action.setBadgeTextColor({ tabId, color: '#f0f2f5' });
    } else {
      await chrome.action.setBadgeText({ tabId, text: formatBadgeCount(count) });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#b3433b' });
      await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
    }
  } catch {
    // Tab may have closed before badge update.
  }
}

async function refreshAllBadges() {
  try {
    const tabs = await chrome.tabs.query({});
    await Promise.all(tabs.map((tab) => updateTabBadge(tab.id, tab.url)));
  } catch {
    // Ignore query failures during startup.
  }
}

async function initialize() {
  const { enabled, allowlist } = await getStoredState();
  await chrome.storage.local.set({
    [STORAGE_ENABLED_KEY]: enabled,
    [STORAGE_ALLOWLIST_KEY]: allowlist
  });
  await applyRulesetState(enabled);
  await syncAllowlistDynamicRules(allowlist);
  await loadTabCounts();
  await refreshAllBadges();
}

chrome.runtime.onInstalled.addListener(initialize);
chrome.runtime.onStartup.addListener(initialize);

if (chrome.declarativeNetRequest.onRuleMatchedDebug) {
  chrome.declarativeNetRequest.onRuleMatchedDebug.addListener(async (event) => {
    if (!event || !event.request || !event.rule) {
      return;
    }
    if (event.rule.rulesetId !== RULESET_ID) {
      return;
    }
    const tabId = event.request.tabId;
    if (typeof tabId !== 'number' || tabId < 0) {
      return;
    }
    const nextCount = (memoryCounts.get(tabId) || 0) + 1;
    memoryCounts.set(tabId, nextCount);
    await persistTabCounts();
    await updateTabBadge(tabId);
  });
}

if (chrome.webNavigation && chrome.webNavigation.onCommitted) {
  chrome.webNavigation.onCommitted.addListener(async (details) => {
    if (details.frameId !== 0 || details.tabId < 0) {
      return;
    }
    memoryCounts.set(details.tabId, 0);
    await persistTabCounts();
    await updateTabBadge(details.tabId, details.url);
  });
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  if (memoryCounts.delete(tabId)) {
    await persistTabCounts();
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  await loadTabCounts();
  await updateTabBadge(tabId);
});

async function sendToActiveTab(payload) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id || !tab.url || /^(chrome|edge|brave|opera|vivaldi|chrome-extension|about):/i.test(tab.url)) {
    return;
  }
  try {
    await chrome.tabs.sendMessage(tab.id, payload);
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });
      await chrome.tabs.sendMessage(tab.id, payload);
    } catch {
      // Page forbids script injection.
    }
  }
}

chrome.commands.onCommand.addListener((command) => {
  if (command === 'clean-screen') {
    sendToActiveTab({ type: 'CLEAN_SCREEN' });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) {
    return false;
  }

  (async () => {
    try {
      if (message.type === 'GET_STATE') {
        await loadTabCounts();
        const { enabled, allowlist } = await getStoredState();
        const tabId = typeof message.tabId === 'number' ? message.tabId : -1;
        const host = extractHost(message.url || '');
        const whitelisted = Boolean(host) && allowlist.includes(host);
        sendResponse({
          ok: true,
          enabled,
          host,
          whitelisted,
          blockedCount: tabId >= 0 ? (memoryCounts.get(tabId) || 0) : 0
        });
        return;
      }

      if (message.type === 'SET_ENABLED') {
        const nextEnabled = Boolean(message.enabled);
        await applyRulesetState(nextEnabled);
        await chrome.storage.local.set({ [STORAGE_ENABLED_KEY]: nextEnabled });
        await refreshAllBadges();
        sendResponse({ ok: true, enabled: nextEnabled });
        return;
      }

      if (message.type === 'TOGGLE_SITE') {
        const host = normalizeHost(message.host || '');
        if (!host) {
          sendResponse({ ok: false, error: 'Dominio inválido' });
          return;
        }
        const { allowlist } = await getStoredState();
        const exists = allowlist.includes(host);
        const nextAllowlist = exists
          ? allowlist.filter((item) => item !== host)
          : [...allowlist, host];

        await chrome.storage.local.set({ [STORAGE_ALLOWLIST_KEY]: nextAllowlist });
        await syncAllowlistDynamicRules(nextAllowlist);
        await refreshAllBadges();
        sendResponse({ ok: true, whitelisted: !exists, allowlist: nextAllowlist });
        return;
      }

      sendResponse({ ok: false });
    } catch (error) {
      sendResponse({ ok: false, error: String(error) });
    }
  })();

  return true;
});
