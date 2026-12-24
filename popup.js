/* Ad Sucks - Creado por Ancor */

const powerBtn = document.getElementById('power-btn');
const powerCaption = document.getElementById('power-caption');
const stateText = document.getElementById('state-text');
const hostLabel = document.getElementById('host-label');
const blockedCountEl = document.getElementById('blocked-count');
const rulesCountEl = document.getElementById('rules-count');
const siteBtn = document.getElementById('site-btn');
const siteBtnLabel = document.getElementById('site-btn-label');
const cleanBtn = document.getElementById('clean-btn');
const pickerBtn = document.getElementById('picker-btn');
const feedbackEl = document.getElementById('feedback');

let activeTab = null;
let currentState = {
  enabled: true,
  host: '',
  whitelisted: false,
  blockedCount: 0
};

function setFeedback(text) {
  feedbackEl.textContent = text;
}

function isScriptableUrl(url) {
  return Boolean(url) && !/^(chrome|edge|brave|opera|vivaldi|chrome-extension|about):/i.test(url);
}

function render() {
  const { enabled, host, whitelisted, blockedCount } = currentState;

  powerBtn.classList.toggle('is-on', enabled);
  powerBtn.setAttribute('aria-pressed', String(enabled));

  if (!enabled) {
    stateText.textContent = 'Pausado';
    stateText.className = 'state-text is-off';
    powerCaption.textContent = 'Protección global desactivada';
  } else if (whitelisted) {
    stateText.textContent = 'En pausa';
    stateText.className = 'state-text is-muted';
    powerCaption.textContent = 'Excluido en este dominio';
  } else {
    stateText.textContent = 'Activo';
    stateText.className = 'state-text';
    powerCaption.textContent = 'Protección global activa';
  }

  hostLabel.textContent = host || 'Página interna';
  blockedCountEl.textContent = String(blockedCount);

  if (!host) {
    siteBtn.disabled = true;
    siteBtn.classList.remove('is-whitelisted');
    siteBtnLabel.textContent = 'Sin dominio web';
  } else {
    siteBtn.disabled = false;
    siteBtn.classList.toggle('is-whitelisted', whitelisted);
    siteBtnLabel.textContent = whitelisted ? 'Reanudar en este sitio' : 'Pausar en este sitio';
  }
}

async function sendTabMessage(payload) {
  if (!activeTab || !activeTab.id || !isScriptableUrl(activeTab.url)) {
    return { ok: false, restricted: true };
  }
  try {
    const res = await chrome.tabs.sendMessage(activeTab.id, payload);
    return res || { ok: true };
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ['content.js']
      });
      const res = await chrome.tabs.sendMessage(activeTab.id, payload);
      return res || { ok: true };
    } catch {
      return { ok: false, restricted: true };
    }
  }
}

async function loadPopup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab || null;

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'GET_STATE',
      tabId: activeTab ? activeTab.id : -1,
      url: activeTab ? activeTab.url || '' : ''
    });
    if (response && response.ok) {
      currentState = {
        enabled: Boolean(response.enabled),
        host: response.host || '',
        whitelisted: Boolean(response.whitelisted),
        blockedCount: typeof response.blockedCount === 'number' ? response.blockedCount : 0
      };
    }
  } catch {
    setFeedback('No se pudo leer el estado de la extensión.');
  }

  try {
    const res = await fetch(chrome.runtime.getURL('rules.json'));
    const rules = await res.json();
    if (Array.isArray(rules)) {
      rulesCountEl.textContent = String(rules.length);
    }
  } catch {
    rulesCountEl.textContent = '—';
  }

  render();
}

powerBtn.addEventListener('click', async () => {
  const nextEnabled = !currentState.enabled;
  powerBtn.disabled = true;
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'SET_ENABLED',
      enabled: nextEnabled
    });
    if (res && res.ok) {
      currentState.enabled = nextEnabled;
      render();
      setFeedback(nextEnabled ? 'Bloqueo global reactivado.' : 'Bloqueo global pausado.');
    } else {
      setFeedback('Error al cambiar el estado del ruleset.');
    }
  } finally {
    powerBtn.disabled = false;
  }
});

siteBtn.addEventListener('click', async () => {
  if (!currentState.host) {
    return;
  }
  siteBtn.disabled = true;
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'TOGGLE_SITE',
      host: currentState.host
    });
    if (res && res.ok) {
      currentState.whitelisted = Boolean(res.whitelisted);
      render();
      setFeedback(
        currentState.whitelisted
          ? `${currentState.host} añadido a lista blanca.`
          : `Bloqueo reactivado en ${currentState.host}.`
      );
    } else {
      setFeedback('No se pudo actualizar la lista blanca.');
    }
  } finally {
    siteBtn.disabled = false;
  }
});

cleanBtn.addEventListener('click', async () => {
  const result = await sendTabMessage({ type: 'CLEAN_SCREEN' });
  if (result.restricted) {
    setFeedback('Esta pestaña no permite limpieza.');
    return;
  }
  const removed = typeof result.removed === 'number' ? result.removed : 0;
  setFeedback(
    removed === 0
      ? 'Scroll restaurado. Sin overlays detectados.'
      : removed === 1
        ? '1 elemento eliminado y scroll restaurado.'
        : `${removed} elementos eliminados y scroll restaurado.`
  );
});

pickerBtn.addEventListener('click', async () => {
  const result = await sendTabMessage({ type: 'START_PICKER' });
  if (result.restricted) {
    setFeedback('El cuentagotas no funciona en páginas internas.');
    return;
  }
  window.close();
});

loadPopup();
