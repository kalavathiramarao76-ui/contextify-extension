// Contextify — Popup Controller

(function () {
  'use strict';

  // Firebase config
  const firebaseConfig = {
    apiKey: "AIzaSyA8_NLsIU-daIZpNmuuAHGDI0ihDrBDqnM",
    authDomain: "app1-99b5a.firebaseapp.com",
    projectId: "app1-99b5a",
    storageBucket: "app1-99b5a.firebasestorage.app",
    messagingSenderId: "967175964103",
    appId: "1:967175964103:web:9aa30081b8538660c6c5e2"
  };

  // Initialize Firebase
  let firebaseApp = null;
  let firebaseAuth = null;
  try {
    if (typeof firebase !== 'undefined') {
      firebaseApp = firebase.initializeApp(firebaseConfig);
      firebaseAuth = firebase.auth();
    }
  } catch (e) {
    console.warn('Firebase init error:', e);
  }

  // DOM Elements
  const $ = (sel) => document.querySelector(sel);
  const views = {
    input: $('#inputView'),
    loading: $('#loadingView'),
    result: $('#resultView'),
    error: $('#errorView'),
    settings: $('#settingsView'),
    auth: $('#authView')
  };

  const textInput = $('#textInput');
  const analyzeBtn = $('#analyzeBtn');
  const settingsBtn = $('#settingsBtn');
  const settingsBackBtn = $('#settingsBackBtn');
  const analysisCountEl = $('#analysisCount');
  const newAnalysisBtn = $('#newAnalysisBtn');
  const copyAnalysisBtn = $('#copyAnalysisBtn');
  const shareBtn = $('#shareBtn');
  const copySuggested = $('#copySuggested');
  const errorRetryBtn = $('#errorRetryBtn');
  const openOptionsBtn = $('#openOptionsBtn');
  const toast = $('#toast');
  const googleSignInBtn = $('#googleSignInBtn');
  const settingsSignInBtn = $('#settingsSignInBtn');
  const signOutBtn = $('#signOutBtn');
  const usageBanner = $('#usageBanner');
  const usageBannerText = $('#usageBannerText');
  const usageBannerFill = $('#usageBannerFill');

  let currentResult = null;
  let previousView = 'input';

  // ---- Google Sign-In ----
  async function doGoogleSignIn() {
    try {
      if (!firebaseAuth) {
        showToast('Sign-in not available. Firebase not loaded.');
        return false;
      }
      const provider = new firebase.auth.GoogleAuthProvider();
      const result = await firebaseAuth.signInWithPopup(provider);
      const user = result.user;
      const userInfo = {
        displayName: user.displayName || 'User',
        email: user.email || '',
        photoURL: user.photoURL || ''
      };

      // Store in chrome storage
      await chrome.storage.local.set({
        isSignedIn: true,
        userInfo: userInfo
      });

      // Notify background
      chrome.runtime.sendMessage({
        type: 'CONTEXTIFY_SIGN_IN',
        userInfo: userInfo
      });

      showToast('Signed in successfully!');
      updateAuthUI();
      return true;
    } catch (err) {
      console.error('Sign-in error:', err);
      if (err.code === 'auth/popup-closed-by-user') {
        showToast('Sign-in cancelled');
      } else {
        showToast('Sign-in failed: ' + (err.message || 'Unknown error'));
      }
      return false;
    }
  }

  async function doSignOut() {
    try {
      if (firebaseAuth) {
        await firebaseAuth.signOut();
      }
      await chrome.storage.local.set({
        isSignedIn: false,
        userInfo: null
      });
      chrome.runtime.sendMessage({ type: 'CONTEXTIFY_SIGN_OUT' });
      showToast('Signed out');
      updateAuthUI();
    } catch (err) {
      console.error('Sign-out error:', err);
    }
  }

  async function updateAuthUI() {
    const { isSignedIn = false, usageCount = 0, userInfo = null } = await chrome.storage.local.get(['isSignedIn', 'usageCount', 'userInfo']);

    // Update usage banner
    if (!isSignedIn && usageCount < 3) {
      usageBanner.classList.remove('hidden');
      const remaining = 3 - usageCount;
      usageBannerText.textContent = `${usageCount}/3 free uses`;
      usageBannerFill.style.width = `${(usageCount / 3) * 100}%`;
    } else if (isSignedIn) {
      usageBanner.classList.add('hidden');
    } else {
      usageBanner.classList.remove('hidden');
      usageBannerText.textContent = '3/3 free uses';
      usageBannerFill.style.width = '100%';
    }

    // Update settings account section
    const userProfile = $('#userProfile');
    const notSignedIn = $('#notSignedIn');
    const settingsUsageText = $('#settingsUsageText');

    if (isSignedIn && userInfo) {
      userProfile.classList.remove('hidden');
      notSignedIn.classList.add('hidden');
      $('#userName').textContent = userInfo.displayName || 'User';
      $('#userEmail').textContent = userInfo.email || '';
      const avatarEl = $('#userAvatar');
      if (userInfo.photoURL) {
        avatarEl.src = userInfo.photoURL;
        avatarEl.style.display = 'block';
      } else {
        avatarEl.style.display = 'none';
      }
    } else {
      userProfile.classList.add('hidden');
      notSignedIn.classList.remove('hidden');
      const remaining = Math.max(0, 3 - usageCount);
      settingsUsageText.textContent = `${remaining}/3 free uses remaining.`;
    }
  }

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
      if (el) el.classList.toggle('hidden', key !== name);
    });
    // Show/hide header based on view
    const header = $('.header');
    if (name === 'settings' || name === 'auth') {
      header.classList.add('hidden');
    } else {
      header.classList.remove('hidden');
    }
    // Show/hide usage banner
    if (name === 'input') {
      updateAuthUI();
    } else {
      usageBanner.classList.add('hidden');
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
    await updateAuthUI();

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
      await chrome.storage.local.remove(['contextifyResult', 'contextifyInput', 'contextifyError']);
    } else if (stored.contextifyError) {
      if (stored.contextifyError === 'FREE_LIMIT_REACHED') {
        showView('auth');
      } else {
        showError(stored.contextifyError);
      }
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
        if (stored.contextifyError === 'FREE_LIMIT_REACHED') {
          showView('auth');
        } else {
          showError(stored.contextifyError);
        }
        await chrome.storage.local.remove(['contextifyError', 'contextifyInput', 'contextifyLoading']);
      }
    };
    check();
  }

  async function loadSettingsData() {
    const { analysisCount = 0, theme = 'system' } = await chrome.storage.sync.get([
      'analysisCount', 'theme'
    ]);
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
          if (response.error === 'FREE_LIMIT_REACHED') {
            showView('auth');
          } else {
            showError(response.error);
          }
        } else {
          displayResult(response.data);
          updateAuthUI();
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
      safe: { class: 'safe', icon: '\u2705', label: 'Safe \u2014 Low Risk' },
      caution: { class: 'caution', icon: '\u26A0\uFE0F', label: 'Caution \u2014 Moderate Risk' },
      warning: { class: 'warning', icon: '\uD83D\uDEA8', label: 'Warning \u2014 High Risk' },
      danger: { class: 'danger', icon: '\uD83D\uDED1', label: 'Danger \u2014 Critical Risk' }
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
    previousView = Object.entries(views).find(([_, el]) => el && !el.classList.contains('hidden'))?.[0] || 'input';
    showView('settings');
    loadSettingsData();
    updateAuthUI();
  });

  settingsBackBtn.addEventListener('click', () => {
    showView(previousView);
    $('.header').classList.remove('hidden');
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

  // Google Sign In buttons
  googleSignInBtn.addEventListener('click', async () => {
    const success = await doGoogleSignIn();
    if (success) {
      showView('input');
      textInput.focus();
    }
  });

  settingsSignInBtn.addEventListener('click', async () => {
    await doGoogleSignIn();
  });

  // Sign Out
  signOutBtn.addEventListener('click', async () => {
    await doSignOut();
  });

  // ---- Start ----
  init();
})();
