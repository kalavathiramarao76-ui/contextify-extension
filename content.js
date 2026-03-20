// Contextify — Content Script
// Shows floating tooltip near selected text with analysis preview

(function () {
  'use strict';

  const TOOLTIP_ID = 'contextify-tooltip';
  let dismissTimer = null;

  function createTooltip() {
    let tooltip = document.getElementById(TOOLTIP_ID);
    if (tooltip) return tooltip;

    tooltip = document.createElement('div');
    tooltip.id = TOOLTIP_ID;
    tooltip.setAttribute('role', 'dialog');
    tooltip.setAttribute('aria-label', 'Contextify Analysis');

    const shadow = tooltip.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = getTooltipStyles();
    shadow.appendChild(style);

    const container = document.createElement('div');
    container.className = 'ctx-container';
    shadow.appendChild(container);

    tooltip._shadow = shadow;
    tooltip._container = container;

    document.body.appendChild(tooltip);
    return tooltip;
  }

  function getTooltipStyles() {
    return `
      .ctx-container {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: #fff;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.08);
        padding: 12px 16px;
        max-width: 340px;
        min-width: 240px;
        font-size: 13px;
        color: #111827;
        line-height: 1.5;
        animation: ctxFadeIn 200ms ease;
        cursor: default;
        z-index: 2147483647;
      }

      @media (prefers-color-scheme: dark) {
        .ctx-container {
          background: #1f2937;
          border-color: #374151;
          color: #f9fafb;
          box-shadow: 0 8px 24px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.3);
        }
        .ctx-risk { border-color: #374151; }
        .ctx-summary { color: #d1d5db; }
        .ctx-footer { border-color: #374151; color: #6b7280; }
        .ctx-close:hover { background: #374151; }
        .ctx-score-bg { stroke: #374151; }
      }

      @keyframes ctxFadeIn {
        from { opacity: 0; transform: translateY(4px) scale(0.97); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .ctx-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
      }

      .ctx-brand {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 700;
        font-size: 13px;
        color: #0d9488;
      }

      .ctx-close {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border: none;
        background: transparent;
        color: #9ca3af;
        border-radius: 6px;
        cursor: pointer;
        font-size: 16px;
        line-height: 1;
        transition: all 150ms ease;
      }

      .ctx-close:hover {
        background: #f3f4f6;
        color: #111827;
      }

      .ctx-risk {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 10px;
        border-radius: 8px;
        font-weight: 600;
        font-size: 12px;
        margin-bottom: 8px;
      }

      .ctx-risk.safe { background: #ecfdf5; color: #10b981; }
      .ctx-risk.caution { background: #fffbeb; color: #f59e0b; }
      .ctx-risk.warning { background: #fff7ed; color: #f97316; }
      .ctx-risk.danger { background: #fef2f2; color: #ef4444; }

      .ctx-score-section {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 8px;
      }

      .ctx-score-ring {
        position: relative;
        width: 40px;
        height: 40px;
        flex-shrink: 0;
      }

      .ctx-score-ring svg {
        width: 40px;
        height: 40px;
      }

      .ctx-score-bg { stroke: #e5e7eb; }

      .ctx-score-fill {
        transition: stroke-dashoffset 800ms ease;
      }

      .ctx-score-val {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        font-size: 12px;
        font-weight: 700;
      }

      .ctx-score-label {
        font-size: 11px;
        color: #6b7280;
      }

      .ctx-summary {
        font-size: 13px;
        color: #374151;
        line-height: 1.5;
        margin-bottom: 8px;
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .ctx-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-top: 1px solid #e5e7eb;
        padding-top: 8px;
        font-size: 11px;
        color: #9ca3af;
      }

      .ctx-open-btn {
        border: none;
        background: #0d9488;
        color: white;
        font-size: 11px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 16px;
        cursor: pointer;
        transition: background 150ms ease;
        font-family: inherit;
      }

      .ctx-open-btn:hover {
        background: #14b8a6;
      }

      .ctx-loading {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 0;
      }

      .ctx-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid #e5e7eb;
        border-top-color: #0d9488;
        border-radius: 50%;
        animation: ctxSpin 600ms linear infinite;
      }

      @keyframes ctxSpin {
        to { transform: rotate(360deg); }
      }

      .ctx-loading-text {
        font-size: 12px;
        color: #6b7280;
      }
    `;
  }

  function positionTooltip(tooltip) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    let top = rect.bottom + window.scrollY + 8;
    let left = rect.left + window.scrollX;

    // Keep within viewport
    const vw = window.innerWidth;
    if (left + 340 > vw) left = vw - 360;
    if (left < 10) left = 10;

    tooltip.style.position = 'absolute';
    tooltip.style.top = top + 'px';
    tooltip.style.left = left + 'px';
    tooltip.style.zIndex = '2147483647';
  }

  function showLoading(text) {
    const tooltip = createTooltip();
    const container = tooltip._container;

    container.innerHTML = `
      <div class="ctx-header">
        <span class="ctx-brand">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0d9488" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="22" y2="22"/></svg>
          Contextify
        </span>
        <button class="ctx-close" title="Close">&times;</button>
      </div>
      <div class="ctx-loading">
        <div class="ctx-spinner"></div>
        <span class="ctx-loading-text">Analyzing text...</span>
      </div>
    `;

    container.querySelector('.ctx-close').addEventListener('click', hideTooltip);
    positionTooltip(tooltip);
    tooltip.style.display = 'block';
  }

  function showResult(data) {
    const tooltip = createTooltip();
    const container = tooltip._container;

    const riskConfig = {
      safe: { icon: '\u2705', label: 'Safe' },
      caution: { icon: '\u26A0\uFE0F', label: 'Caution' },
      warning: { icon: '\uD83D\uDEA8', label: 'Warning' },
      danger: { icon: '\uD83D\uDED1', label: 'Danger' }
    };
    const risk = riskConfig[data.riskLevel] || riskConfig.safe;
    const score = Math.min(100, Math.max(0, data.manipulationScore || 0));
    const circumference = 2 * Math.PI * 15;
    const offset = circumference - (score / 100) * circumference;

    let scoreColor = '#10b981';
    if (score > 75) scoreColor = '#ef4444';
    else if (score > 50) scoreColor = '#f97316';
    else if (score > 25) scoreColor = '#f59e0b';

    container.innerHTML = `
      <div class="ctx-header">
        <span class="ctx-brand">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0d9488" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="22" y2="22"/></svg>
          Contextify
        </span>
        <button class="ctx-close" title="Close">&times;</button>
      </div>
      <div class="ctx-risk ${data.riskLevel || 'safe'}">
        <span>${risk.icon}</span>
        <span>${risk.label}</span>
      </div>
      <div class="ctx-score-section">
        <div class="ctx-score-ring">
          <svg viewBox="0 0 40 40">
            <circle class="ctx-score-bg" cx="20" cy="20" r="15" fill="none" stroke-width="4"/>
            <circle class="ctx-score-fill" cx="20" cy="20" r="15" fill="none" stroke-width="4"
              stroke="${scoreColor}" stroke-dasharray="${circumference}" stroke-dashoffset="${circumference}"
              stroke-linecap="round" transform="rotate(-90 20 20)"/>
          </svg>
          <span class="ctx-score-val">${score}</span>
        </div>
        <span class="ctx-score-label">Manipulation Score</span>
      </div>
      <p class="ctx-summary">${escapeHtml(data.summary || '')}</p>
      <div class="ctx-footer">
        <span>Click for full analysis</span>
        <button class="ctx-open-btn">Open</button>
      </div>
    `;

    container.querySelector('.ctx-close').addEventListener('click', hideTooltip);
    container.querySelector('.ctx-open-btn').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_POPUP' });
      hideTooltip();
    });

    positionTooltip(tooltip);
    tooltip.style.display = 'block';

    // Animate score ring
    setTimeout(() => {
      const fill = tooltip._shadow.querySelector('.ctx-score-fill');
      if (fill) fill.style.strokeDashoffset = offset;
    }, 100);

    // Auto-dismiss after 10 seconds
    clearTimeout(dismissTimer);
    dismissTimer = setTimeout(hideTooltip, 10000);
  }

  function showErrorTooltip(error) {
    const tooltip = createTooltip();
    const container = tooltip._container;

    container.innerHTML = `
      <div class="ctx-header">
        <span class="ctx-brand">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0d9488" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="22" y2="22"/></svg>
          Contextify
        </span>
        <button class="ctx-close" title="Close">&times;</button>
      </div>
      <p class="ctx-summary" style="color:#ef4444">${escapeHtml(error)}</p>
    `;

    container.querySelector('.ctx-close').addEventListener('click', hideTooltip);
    positionTooltip(tooltip);
    tooltip.style.display = 'block';

    clearTimeout(dismissTimer);
    dismissTimer = setTimeout(hideTooltip, 8000);
  }

  function hideTooltip() {
    const tooltip = document.getElementById(TOOLTIP_ID);
    if (tooltip) {
      tooltip.style.display = 'none';
    }
    clearTimeout(dismissTimer);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // Listen for messages from background script
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.type) {
      case 'CONTEXTIFY_LOADING':
        showLoading(message.text);
        break;
      case 'CONTEXTIFY_RESULT':
        showResult(message.result);
        break;
      case 'CONTEXTIFY_ERROR':
        showErrorTooltip(message.error);
        break;
    }
  });

  // Hide tooltip on click outside
  document.addEventListener('mousedown', (e) => {
    const tooltip = document.getElementById(TOOLTIP_ID);
    if (tooltip && e.target !== tooltip && !tooltip.contains(e.target)) {
      hideTooltip();
    }
  });

  // Hide tooltip on scroll
  let scrollTimer;
  window.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(hideTooltip, 100);
  }, { passive: true });
})();
