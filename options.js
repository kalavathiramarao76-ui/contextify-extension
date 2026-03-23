// Contextify — Options Page Controller

(function () {
  'use strict';

  const totalCount = document.getElementById('totalCount');
  const historyCount = document.getElementById('historyCount');
  const historyList = document.getElementById('historyList');
  const clearHistory = document.getElementById('clearHistory');
  const optSignOut = document.getElementById('optSignOut');
  const signedInInfo = document.getElementById('signedInInfo');
  const notSignedInInfo = document.getElementById('notSignedInInfo');
  const accountStatus = document.getElementById('accountStatus');
  const accountEmail = document.getElementById('accountEmail');

  // ---- Theme ----
  async function initTheme() {
    const { theme = 'system' } = await chrome.storage.sync.get('theme');
    applyTheme(theme);
    document.querySelectorAll('.theme-option').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.theme === theme);
    });
  }

  function applyTheme(theme) {
    if (theme === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }

  document.querySelectorAll('.theme-option').forEach(btn => {
    btn.addEventListener('click', async () => {
      const theme = btn.dataset.theme;
      document.querySelectorAll('.theme-option').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyTheme(theme);
      await chrome.storage.sync.set({ theme });
    });
  });

  // ---- Account ----
  async function loadAccountInfo() {
    const { isSignedIn = false, userInfo = null } = await chrome.storage.local.get(['isSignedIn', 'userInfo']);
    if (isSignedIn && userInfo) {
      signedInInfo.style.display = 'block';
      notSignedInInfo.style.display = 'none';
      accountStatus.textContent = 'Signed in as ' + (userInfo.displayName || 'User');
      accountEmail.textContent = userInfo.email || '';
    } else {
      signedInInfo.style.display = 'none';
      notSignedInInfo.style.display = 'block';
    }
  }

  optSignOut.addEventListener('click', async () => {
    if (confirm('Sign out of Contextify?')) {
      await chrome.storage.local.set({ isSignedIn: false, userInfo: null });
      chrome.runtime.sendMessage({ type: 'CONTEXTIFY_SIGN_OUT' });
      loadAccountInfo();
    }
  });

  // ---- Stats & History ----
  async function loadHistory() {
    const { analysisCount = 0 } = await chrome.storage.sync.get('analysisCount');
    const { analysisHistory = [] } = await chrome.storage.local.get('analysisHistory');

    totalCount.textContent = analysisCount;
    historyCount.textContent = analysisHistory.length;

    if (analysisHistory.length === 0) {
      historyList.innerHTML = '<p class="empty-state">No analysis history yet.</p>';
      return;
    }

    historyList.innerHTML = '';
    analysisHistory.forEach(item => {
      const div = document.createElement('div');
      div.className = 'history-item';

      const riskLevel = item.result?.riskLevel || 'safe';
      const date = new Date(item.timestamp);
      const timeStr = date.toLocaleDateString(undefined, {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
      });

      div.innerHTML = `
        <div class="history-risk ${riskLevel}"></div>
        <div class="history-content">
          <div class="history-text">${escapeHtml(item.inputText)}</div>
          <div class="history-meta">${timeStr} &middot; Score: ${item.result?.manipulationScore ?? '?'}/100</div>
        </div>
      `;

      historyList.appendChild(div);
    });
  }

  clearHistory.addEventListener('click', async () => {
    if (confirm('Clear all analysis history? This cannot be undone.')) {
      await chrome.storage.local.set({ analysisHistory: [] });
      await chrome.storage.sync.set({ analysisCount: 0 });
      loadHistory();
    }
  });

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ---- Init ----
  initTheme();
  loadAccountInfo();
  loadHistory();
})();
