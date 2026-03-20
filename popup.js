// Contextify — Popup Controller

(function () {
  'use strict';

  // DOM Elements
  const $ = (sel) => document.querySelector(sel);
  const views = {
    input: $('#inputView'),
    loading: $('#loadingView'),
    result: $('#resultView'),
    error: $('#errorView'),
    settings: $('#settingsView')
  };

  const textInput = $('#textInput');
  const analyzeBtn = $('#analyzeBtn');
  const settingsBtn = $('#settingsBtn');
  const settingsBackBtn = $('#settingsBackBtn');
  const apiKeyInput = $('#apiKeyInput');
  const toggleApiKey = $('#toggleApiKey');
  const saveApiKeyBtn = $('#saveApiKeyBtn');
  const apiKeyStatus = $('#apiKeyStatus');
  const analysisCountEl = $('#analysisCount');
  const newAnalysisBtn = $('#newAnalysisBtn');
  const copyAnalysisBtn = $('#copyAnalysisBtn');
  const shareBtn = $('#shareBtn');
  const copySuggested = $('#copySuggested');
  const errorRetryBtn = $('#errorRetryBtn');
  const openOptionsBtn = $('#openOptionsBtn');
  const toast = $('#toast');

  let currentResult = null;
  let previousView = 'input';

  // ---- Theme Management ----
  async function initTheme() {
    const { theme = 'system' } = await chrome.storage.sync.get('theme');
    applyTheme(theme);
    document.querySelectorAll('.theme-btn').forEach(btn => {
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

  // ---- View Management ----
  function showView(name) {
    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle('hidden', key !== name);
    });
    // Show/hide header based on view
    const header = $('.header');
    if (name === 'settings') {
      header.classList.add('hidden');
    } else {
      header.classList.remove('hidden');
    }
  }

  // ---- Toast ----
  function showToast(message) {
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2500);
  }

  // ---- Init ----
  async function init() {
    await initTheme();

    // Check for pending result from context menu
    const stored = await chrome.storage.local.get([
      'contextifyInput', 'contextifyLoading', 'contextifyResult', 'contextifyError'
    ]);

    if (stored.contextifyLoading) {
      showView('loading');
      pollForResult();
    } else if (stored.contextifyResult) {
      textInput.value = stored.contextifyInput || '';
      displayResult(stored.contextifyResult);
      // Clear stored result
      await chrome.storage.local.remove(['contextifyResult', 'contextifyInput', 'contextifyError']);
    } else if (stored.contextifyError) {
      showError(stored.contextifyError);
      await chrome.storage.local.remove(['contextifyError', 'contextifyInput']);
    } else {
      showView('input');
    }

    // Load settings data
    loadSettingsData();
  }

  async function pollForResult() {
    const check = async () => {
      const stored = await chrome.storage.local.get([
        'contextifyLoading', 'contextifyResult', 'contextifyError'
      ]);
      if (stored.contextifyLoading) {
        setTimeout(check, 300);
      } else if (stored.contextifyResult) {
        displayResult(stored.contextifyResult);
        await chrome.storage.local.remove(['contextifyResult', 'contextifyInput', 'contextifyError', 'contextifyLoading']);
      } else if (stored.contextifyError) {
        showError(stored.contextifyError);
        await chrome.storage.local.remove(['contextifyError', 'contextifyInput', 'contextifyLoading']);
      }
    };
    check();
  }

  async function loadSettingsData() {
    const { groqApiKey, analysisCount = 0, theme = 'system' } = await chrome.storage.sync.get([
      'groqApiKey', 'analysisCount', 'theme'
    ]);
    if (groqApiKey) {
      apiKeyInput.value = groqApiKey;
      apiKeyStatus.textContent = 'API key saved';
      apiKeyStatus.classList.remove('error');
    }
    analysisCountEl.textContent = analysisCount;
  }

  // ---- Analysis ----
  async function runAnalysis(text) {
    if (!text.trim()) {
      showToast('Please enter some text to analyze');
      return;
    }

    showView('loading');

    chrome.runtime.sendMessage(
      { type: 'CONTEXTIFY_ANALYZE', text: text.trim() },
      (response) => {
        if (chrome.runtime.lastError) {
          showError('Extension error. Please try again.');
          return;
        }
        if (response.error) {
          showError(response.error);
        } else {
          displayResult(response.data);
        }
      }
    );
  }

  // ---- Display Result ----
  function displayResult(data) {
    currentResult = data;
    showView('result');

    // Risk Banner
    const banner = $('#riskBanner');
    const riskIcon = $('#riskIcon');
    const riskLabel = $('#riskLabel');

    banner.className = 'risk-banner';
    const riskConfig = {
      safe: { class: 'safe', icon: '\u2705', label: 'Safe — Low Risk' },
      caution: { class: 'caution', icon: '\u26A0\uFE0F', label: 'Caution — Moderate Risk' },
      warning: { class: 'warning', icon: '\uD83D\uDEA8', label: 'Warning — High Risk' },
      danger: { class: 'danger', icon: '\uD83D\uDED1', label: 'Danger — Critical Risk' }
    };
    const risk = riskConfig[data.riskLevel] || riskConfig.safe;
    banner.classList.add(risk.class);
    riskIcon.textContent = risk.icon;
    riskLabel.textContent = risk.label;

    // Manipulation Score
    const score = Math.min(100, Math.max(0, data.manipulationScore || 0));
    const circumference = 2 * Math.PI * 52; // r=52
    const offset = circumference - (score / 100) * circumference;

    const ring = $('#scoreRing');
    const scoreValue = $('#scoreValue');
    const scoreDesc = $('#scoreDesc');

    // Set color based on score
    let scoreColor = '#10B981';
    if (score > 75) scoreColor = '#EF4444';
    else if (score > 50) scoreColor = '#F97316';
    else if (score > 25) scoreColor = '#F59E0B';

    ring.style.stroke = scoreColor;
    // Animate after a brief delay
    setTimeout(() => {
      ring.style.strokeDashoffset = offset;
    }, 100);

    scoreValue.textContent = score;

    const scoreDescriptions = [
      [0, 'Completely transparent'],
      [15, 'Very low manipulation'],
      [30, 'Minor concerns'],
      [50, 'Notable manipulation tactics'],
      [70, 'Significant manipulation'],
      [85, 'Highly manipulative'],
      [100, 'Extreme manipulation detected']
    ];
    scoreDesc.textContent = scoreDescriptions.reduce((acc, [threshold, desc]) =>
      score >= threshold ? desc : acc, 'Analyzing...');

    // Summary
    $('#summaryText').textContent = data.summary || 'No summary available.';

    // Key Points
    const keyPointsList = $('#keyPointsList');
    keyPointsList.innerHTML = '';
    (data.keyPoints || []).forEach(point => {
      const li = document.createElement('li');
      li.textContent = point;
      keyPointsList.appendChild(li);
    });
    $('#keyPointsCard').classList.toggle('hidden', !data.keyPoints?.length);

    // Red Flags
    const flagsList = $('#flagsList');
    flagsList.innerHTML = '';
    const flags = data.flags || [];
    if (flags.length > 0) {
      flags.forEach(flag => {
        const item = document.createElement('div');
        item.className = 'flag-item';

        const typeIcons = {
          manipulation: '\uD83C\uDFAD',
          legal: '\u2696\uFE0F',
          financial: '\uD83D\uDCB0',
          emotional: '\uD83D\uDC94',
          deception: '\uD83E\uDD25',
          pressure: '\u23F1\uFE0F',
          ambiguity: '\uD83C\uDF2B\uFE0F'
        };

        item.innerHTML = `
          <div class="flag-header">
            <span class="flag-type-icon">${typeIcons[flag.type] || '\uD83D\uDEA9'}</span>
            <span class="flag-quote">"${escapeHtml(flag.text || '')}"</span>
            <span class="flag-severity ${flag.severity || 'medium'}">${flag.severity || 'medium'}</span>
            <svg class="flag-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
          </div>
          <div class="flag-details">
            <p class="flag-reason">${escapeHtml(flag.reason || '')}</p>
          </div>
        `;

        item.querySelector('.flag-header').addEventListener('click', () => {
          item.classList.toggle('expanded');
        });

        flagsList.appendChild(item);
      });
      $('#flagsCard').classList.remove('hidden');
    } else {
      $('#flagsCard').classList.add('hidden');
    }

    // Hidden Meanings
    const hiddenList = $('#hiddenList');
    hiddenList.innerHTML = '';
    (data.hiddenMeanings || []).forEach(meaning => {
      const li = document.createElement('li');
      li.textContent = meaning;
      hiddenList.appendChild(li);
    });
    $('#hiddenCard').classList.toggle('hidden', !data.hiddenMeanings?.length);

    // Tone
    const toneValue = $('#toneValue');
    toneValue.textContent = data.toneAnalysis || 'Neutral';
    $('#toneSection').classList.toggle('hidden', !data.toneAnalysis);

    // Suggested Response
    $('#suggestedText').textContent = data.suggestedResponse || '';
    $('#suggestedCard').classList.toggle('hidden', !data.suggestedResponse);

    // Refresh analysis count
    chrome.storage.sync.get('analysisCount', ({ analysisCount = 0 }) => {
      analysisCountEl.textContent = analysisCount;
    });
  }

  function showError(message) {
    showView('error');
    $('#errorText').textContent = message;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ---- Format Analysis for Copy ----
  function formatAnalysisText(data) {
    let text = `CONTEXTIFY ANALYSIS\n${'='.repeat(40)}\n\n`;
    text += `Risk Level: ${(data.riskLevel || 'unknown').toUpperCase()}\n`;
    text += `Manipulation Score: ${data.manipulationScore || 0}/100\n\n`;
    text += `SUMMARY\n${data.summary || ''}\n\n`;

    if (data.keyPoints?.length) {
      text += `KEY POINTS\n`;
      data.keyPoints.forEach(p => text += `  - ${p}\n`);
      text += '\n';
    }

    if (data.flags?.length) {
      text += `RED FLAGS\n`;
      data.flags.forEach(f => {
        text += `  [${(f.severity || '').toUpperCase()}] "${f.text}"\n`;
        text += `    Reason: ${f.reason}\n`;
      });
      text += '\n';
    }

    if (data.hiddenMeanings?.length) {
      text += `HIDDEN MEANINGS\n`;
      data.hiddenMeanings.forEach(m => text += `  - ${m}\n`);
      text += '\n';
    }

    if (data.toneAnalysis) {
      text += `TONE: ${data.toneAnalysis}\n\n`;
    }

    if (data.suggestedResponse) {
      text += `SUGGESTED RESPONSE\n${data.suggestedResponse}\n`;
    }

    return text;
  }

  // ---- Event Listeners ----

  // Analyze button
  analyzeBtn.addEventListener('click', () => {
    runAnalysis(textInput.value);
  });

  // Enter key in textarea (Ctrl/Cmd + Enter)
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      runAnalysis(textInput.value);
    }
  });

  // Chips
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      textInput.focus();

      const placeholders = {
        message: 'Paste a text message to analyze for tone and manipulation...',
        contract: 'Paste contract or terms of service text to decode the fine print...',
        medical: 'Paste medical bill or insurance text to understand charges...',
        email: 'Paste an email to analyze the sender\'s intent and tone...'
      };
      textInput.placeholder = placeholders[chip.dataset.type] || textInput.placeholder;
    });
  });

  // Settings
  settingsBtn.addEventListener('click', () => {
    previousView = Object.entries(views).find(([_, el]) => !el.classList.contains('hidden'))?.[0] || 'input';
    showView('settings');
    loadSettingsData();
  });

  settingsBackBtn.addEventListener('click', () => {
    showView(previousView);
    // Re-show header
    $('.header').classList.remove('hidden');
  });

  // API Key
  toggleApiKey.addEventListener('click', () => {
    const isPassword = apiKeyInput.type === 'password';
    apiKeyInput.type = isPassword ? 'text' : 'password';
  });

  saveApiKeyBtn.addEventListener('click', async () => {
    const key = apiKeyInput.value.trim();
    if (!key) {
      apiKeyStatus.textContent = 'Please enter an API key';
      apiKeyStatus.classList.add('error');
      return;
    }
    await chrome.storage.sync.set({ groqApiKey: key });
    apiKeyStatus.textContent = 'API key saved successfully';
    apiKeyStatus.classList.remove('error');
    showToast('API key saved');
  });

  // Theme buttons
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const theme = btn.dataset.theme;
      document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyTheme(theme);
      await chrome.storage.sync.set({ theme });
    });
  });

  // New Analysis
  newAnalysisBtn.addEventListener('click', () => {
    textInput.value = '';
    currentResult = null;
    // Reset score ring
    $('#scoreRing').style.strokeDashoffset = '326.73';
    showView('input');
    textInput.focus();
  });

  // Copy Analysis
  copyAnalysisBtn.addEventListener('click', () => {
    if (!currentResult) return;
    navigator.clipboard.writeText(formatAnalysisText(currentResult))
      .then(() => showToast('Analysis copied to clipboard'))
      .catch(() => showToast('Failed to copy'));
  });

  // Copy Suggested Response
  copySuggested.addEventListener('click', () => {
    if (!currentResult?.suggestedResponse) return;
    navigator.clipboard.writeText(currentResult.suggestedResponse)
      .then(() => showToast('Response copied'))
      .catch(() => showToast('Failed to copy'));
  });

  // Share
  shareBtn.addEventListener('click', () => {
    if (!currentResult) return;
    const text = formatAnalysisText(currentResult);
    if (navigator.share) {
      navigator.share({ title: 'Contextify Analysis', text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text)
        .then(() => showToast('Analysis copied to clipboard'))
        .catch(() => showToast('Failed to copy'));
    }
  });

  // Error retry
  errorRetryBtn.addEventListener('click', () => {
    if (textInput.value.trim()) {
      runAnalysis(textInput.value);
    } else {
      showView('input');
    }
  });

  // Open options page
  openOptionsBtn.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  // ---- Start ----
  init();
})();
