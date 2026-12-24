/* Ad Sucks - Creado por Ancor */

(() => {
  if (window.__adSucksLoaded) {
    return;
  }
  window.__adSucksLoaded = true;

  const CONSENT_AND_PAYWALL_SELECTORS = [
    '#onetrust-consent-sdk',
    '#onetrust-banner-sdk',
    '.onetrust-pc-dark-filter',
    '#CybotCookiebotDialog',
    '#CybotCookiebotDialogBodyUnderlay',
    '.cc-window',
    '.cc-banner',
    '.qc-cmp2-container',
    '#qc-cmp2-container',
    '#didomi-host',
    '.didomi-popup-backdrop',
    '.fc-consent-root',
    '#sp_message_container',
    '[id^="sp_message_container_"]',
    '#usercentrics-root',
    '.cookie-banner',
    '.cookie-consent',
    '.cookie-notice',
    '.cookie-modal',
    '.cookie-overlay',
    '.cookies-banner',
    '.cookies-modal',
    '#cookie-banner',
    '#cookie-consent',
    '#cookie-notice',
    '#cookieBanner',
    '#cookieConsent',
    '.gdpr-banner',
    '.gdpr-modal',
    '.consent-banner',
    '.consent-modal',
    '.consent-overlay',
    '[aria-label*="cookie" i]',
    '[aria-label*="consent" i]',
    '[id*="cookie-law" i]',
    '[class*="cookie-law" i]',
    '.tp-modal',
    '.tp-backdrop',
    '.pw-overlay',
    '.paywall',
    '.paywall-overlay',
    '.paywall-modal',
    '.paywall-wall',
    '.paywall-fade',
    '#paywall',
    '#paywall-modal',
    '[data-paywall]',
    '[data-testid*="paywall" i]',
    '[id*="paywall" i]',
    '[class*="paywall-overlay" i]',
    '[class*="paywall-modal" i]',
    '[class*="regwall" i]',
    '[class*="meter-wall" i]'
  ];

  const EMPTY_AD_SELECTORS = [
    'ins.adsbygoogle',
    '[id^="google_ads_iframe"]',
    '[id^="div-gpt-ad"]',
    '[data-ad-slot]',
    '[data-ad-client]',
    '[data-google-query-id]',
    '.adsbygoogle',
    '.ad-container',
    '.ad-wrapper',
    '.ad-slot',
    '.ad-banner',
    '.ads-container',
    '.gpt-ad',
    '.taboola-widget',
    '[id^="taboola-"]',
    '.OUTBRAIN',
    '[data-widget-id*="taboola" i]',
    '.mgid-widget',
    '[id^="rcjsload_"]'
  ];

  const OVERLAY_KEYWORDS =
    /\b(cookie|cookies|consent|consentimiento|gdpr|privacidad|privacy|suscr[ií]b|subscribe|paywall|solo para suscriptores|inicia sesi[oó]n para seguir|newsletter|accept all|aceptar todas|gestionar preferencias)\b/i;

  const SCROLL_LOCK_CLASSES = [
    'modal-open',
    'no-scroll',
    'noscroll',
    'overflow-hidden',
    'scroll-lock',
    'scroll-locked',
    'fc-ab-root',
    'didomi-popup-open',
    'tp-modal-open',
    'sp-message-open',
    'paywall-active',
    'has-paywall'
  ];

  let pickerActive = false;
  let hoveredEl = null;
  let highlightBox = null;
  let pickerLabel = null;
  let lastCleanTime = 0;

  function isSafeRoot(el) {
    return (
      !el ||
      el === document.documentElement ||
      el === document.body ||
      el.dataset.adSucksUi === 'true'
    );
  }

  function isMainNavigation(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'header' || tag === 'nav') {
      return true;
    }
    const role = el.getAttribute('role');
    if (role === 'navigation' || role === 'banner') {
      return true;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top <= 4 && rect.height <= 96 && rect.width >= window.innerWidth * 0.7) {
      const text = (el.textContent || '').trim();
      if (text.length < 300 && !OVERLAY_KEYWORDS.test(text)) {
        return true;
      }
    }
    return false;
  }

  function isEmptyAdNode(el) {
    if (isSafeRoot(el)) {
      return false;
    }
    const text = (el.textContent || '').trim();
    const hasVisibleMedia = el.querySelector('img, video, canvas, svg');
    if (
      el.matches(
        'ins.adsbygoogle, [id^="google_ads_iframe"], [id^="div-gpt-ad"], [id^="taboola-"], .OUTBRAIN, .mgid-widget'
      )
    ) {
      return true;
    }
    return text.length === 0 && !hasVisibleMedia;
  }

  function restoreScrollAndBlur() {
    const targets = [document.documentElement, document.body];
    for (const target of targets) {
      if (!target) {
        continue;
      }
      target.style.setProperty('overflow', 'auto', 'important');
      target.style.setProperty('overflow-y', 'auto', 'important');
      target.style.setProperty('position', 'static', 'important');
      target.style.setProperty('height', 'auto', 'important');
      for (const cls of SCROLL_LOCK_CLASSES) {
        target.classList.remove(cls);
      }
    }

    const articleContainers = document.querySelectorAll(
      'main, article, [class*="article" i], [class*="content" i], [class*="story" i]'
    );
    for (const node of articleContainers) {
      const style = window.getComputedStyle(node);
      if (style.filter && style.filter.includes('blur')) {
        node.style.setProperty('filter', 'none', 'important');
      }
      if (style.userSelect === 'none') {
        node.style.setProperty('user-select', 'auto', 'important');
      }
      if (style.overflow === 'hidden' && node.scrollHeight > node.clientHeight + 120) {
        node.style.setProperty('max-height', 'none', 'important');
        node.style.setProperty('overflow', 'visible', 'important');
      }
    }
  }

  function removeClutter() {
    let removed = 0;
    const processed = new Set();

    for (const selector of CONSENT_AND_PAYWALL_SELECTORS) {
      let nodes;
      try {
        nodes = document.querySelectorAll(selector);
      } catch {
        continue;
      }
      for (const el of nodes) {
        if (isSafeRoot(el) || processed.has(el)) {
          continue;
        }
        processed.add(el);
        el.remove();
        removed += 1;
      }
    }

    const candidates = document.querySelectorAll('div, section, aside, dialog, iframe');
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (const el of candidates) {
      if (isSafeRoot(el) || !el.isConnected || isMainNavigation(el)) {
        continue;
      }
      const style = window.getComputedStyle(el);
      if (style.position !== 'fixed' && style.position !== 'sticky') {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        continue;
      }
      const zIndex = Number.parseInt(style.zIndex, 10) || 0;
      const areaRatio = (rect.width * rect.height) / Math.max(1, vw * vh);
      const text = `${el.id} ${typeof el.className === 'string' ? el.className : ''} ${(el.textContent || '').slice(0, 450)}`;
      const isBackdrop =
        areaRatio >= 0.7 &&
        zIndex >= 50 &&
        (style.backgroundColor.includes('rgba') ||
          Number.parseFloat(style.opacity) < 1 ||
          style.backdropFilter !== 'none');
      const isFloatingPrompt = zIndex >= 100 && areaRatio >= 0.08 && OVERLAY_KEYWORDS.test(text);
      const isStickyAdBar =
        zIndex >= 50 &&
        rect.bottom >= vh - 8 &&
        rect.height >= 40 &&
        rect.height <= vh * 0.35 &&
        /\b(ad|ads|banner|promo|consent|cookie|subscribe|paywall|suscr)\b/i.test(text);

      if (isBackdrop || isFloatingPrompt || isStickyAdBar) {
        el.remove();
        removed += 1;
      }
    }

    for (const selector of EMPTY_AD_SELECTORS) {
      let nodes;
      try {
        nodes = document.querySelectorAll(selector);
      } catch {
        continue;
      }
      for (const el of nodes) {
        if (!el.isConnected || !isEmptyAdNode(el)) {
          continue;
        }
        el.remove();
        removed += 1;
      }
    }

    restoreScrollAndBlur();
    return removed;
  }

  function cleanScreen() {
    const now = Date.now();
    if (now - lastCleanTime < 250) {
      return 0;
    }
    lastCleanTime = now;
    return removeClutter();
  }

  function createPickerOverlay() {
    highlightBox = document.createElement('div');
    highlightBox.dataset.adSucksUi = 'true';
    Object.assign(highlightBox.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483646',
      border: '2px solid #c94e43',
      backgroundColor: 'rgba(201, 78, 67, 0.14)',
      boxSizing: 'border-box',
      transition: 'all 40ms linear',
      display: 'none'
    });

    pickerLabel = document.createElement('div');
    pickerLabel.dataset.adSucksUi = 'true';
    Object.assign(pickerLabel.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483647',
      backgroundColor: '#16171a',
      color: '#f1f2f4',
      border: '1px solid #32353c',
      padding: '4px 8px',
      fontSize: '11px',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      lineHeight: '1.2',
      display: 'none'
    });

    document.documentElement.appendChild(highlightBox);
    document.documentElement.appendChild(pickerLabel);
  }

  function formatTargetLabel(el) {
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const firstClass =
      typeof el.className === 'string' && el.className.trim()
        ? `.${el.className.trim().split(/\s+/)[0]}`
        : '';
    return `${tag}${id}${firstClass}  ·  clic eliminar  ·  Esc cancelar`;
  }

  function handlePointerMove(event) {
    if (!pickerActive) {
      return;
    }
    const target = document.elementFromPoint(event.clientX, event.clientY);
    if (!target || isSafeRoot(target)) {
      highlightBox.style.display = 'none';
      pickerLabel.style.display = 'none';
      hoveredEl = null;
      return;
    }
    hoveredEl = target;
    const rect = target.getBoundingClientRect();
    highlightBox.style.display = 'block';
    highlightBox.style.top = `${rect.top}px`;
    highlightBox.style.left = `${rect.left}px`;
    highlightBox.style.width = `${rect.width}px`;
    highlightBox.style.height = `${rect.height}px`;

    pickerLabel.textContent = formatTargetLabel(target);
    pickerLabel.style.display = 'block';
    const labelTop = rect.top > 28 ? rect.top - 26 : Math.min(window.innerHeight - 28, rect.bottom + 6);
    const labelLeft = Math.max(8, Math.min(window.innerWidth - 260, rect.left));
    pickerLabel.style.top = `${labelTop}px`;
    pickerLabel.style.left = `${labelLeft}px`;
  }

  function handlePickerClick(event) {
    if (!pickerActive) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (hoveredEl && !isSafeRoot(hoveredEl)) {
      hoveredEl.remove();
      restoreScrollAndBlur();
    }
    stopPicker();
  }

  function handlePickerKey(event) {
    if (event.key === 'Escape' && pickerActive) {
      event.preventDefault();
      event.stopPropagation();
      stopPicker();
    }
  }

  function handleContextCancel(event) {
    if (!pickerActive) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    stopPicker();
  }

  function startPicker() {
    if (pickerActive) {
      return;
    }
    pickerActive = true;
    createPickerOverlay();
    document.documentElement.style.cursor = 'crosshair';
    document.addEventListener('mousemove', handlePointerMove, true);
    document.addEventListener('click', handlePickerClick, true);
    document.addEventListener('keydown', handlePickerKey, true);
    document.addEventListener('contextmenu', handleContextCancel, true);
  }

  function stopPicker() {
    if (!pickerActive) {
      return;
    }
    pickerActive = false;
    hoveredEl = null;
    document.documentElement.style.cursor = '';
    document.removeEventListener('mousemove', handlePointerMove, true);
    document.removeEventListener('click', handlePickerClick, true);
    document.removeEventListener('keydown', handlePickerKey, true);
    document.removeEventListener('contextmenu', handleContextCancel, true);
    if (highlightBox) {
      highlightBox.remove();
      highlightBox = null;
    }
    if (pickerLabel) {
      pickerLabel.remove();
      pickerLabel = null;
    }
  }

  document.addEventListener('keydown', (event) => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      cleanScreen();
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) {
      return false;
    }
    if (message.type === 'CLEAN_SCREEN') {
      const removed = cleanScreen();
      sendResponse({ ok: true, removed });
      return true;
    }
    if (message.type === 'START_PICKER') {
      startPicker();
      sendResponse({ ok: true });
      return true;
    }
    if (message.type === 'STOP_PICKER') {
      stopPicker();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });
})();
