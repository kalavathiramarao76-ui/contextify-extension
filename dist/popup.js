// Contextify — Popup Controller

(function () {
  'use strict';

  // Google OAuth config (from Firebase project)
  const GOOGLE_CLIENT_ID = '967175964103-v7q5q4v8j9k8j9k8j9k8j9k8j9k8j9k8.apps.googleusercontent.com';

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

  // ---- Google Sign-In using chrome.identity ----
  async function doGoogleSignIn() {
    try {
      // Use chrome.identity.launchWebAuthFlow for Google OAuth
      const redirectURL = chrome.identity.getRedirectURL();
      const clientId = '967175964103-v7q5q4v8j9k8j9k8j9k8j9k8j9k8j9k8.apps.googleusercontent.com';
      const authURL = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&response_type=token&redirect_uri=${encodeURIComponent(redirectURL)}&scope=openid%20email%20profile`;

      const responseURL = await new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow(
          { url: authURL, interactive: true },
          (responseUrl) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              resolve(responseUrl);
            }
          }
        );
      });

      // Extract access token from response URL
      const url = new URL(responseURL);
      const hashParams = new URLSearchParams(url.hash.substring(1));
      const accessToken = hashParams.get('access_token');

      if (!accessToken) {
        throw new Error('No access token received');
      }

      // Fetch user info from Google API
      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (!response.ok) {
        throw new Error('Failed to get user info');
      }

      const profile = await response.json();
      const userInfo = {
        displayName: profile.name || 'User',
        email: profile.email || '',
        photoURL: profile.picture || ''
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
      showView('input');
      return true;
    } catch (err) {
      console.error('Sign-in error:', err);
      if (err.message.includes('canceled') || err.message.includes('cancelled') || err.message.includes('closed')) {
        showToast('Sign-in cancelled');
      } else {
        showToast('Sign-in failed: ' + err.message);
      }
      return false;
    }
  }

  async function doSignOut() {
    try {
      // Revoke the token
      chrome.identity.getAuthToken({ interactive: false }, (token) => {
        if (token) {
          chrome.identity.removeCachedAuthToken({ token }, () => {
            fetch(`https://accounts.google.com/o/oauth2/revoke?token=${token}`);
          });
        }
      });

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
      usageBannerText.textContent = `${usageCount}/3 free uses`;
      usageBannerFill.style.width = `${(usageCount / 3) * 100}%`;
    } else if (isSignedIn) {
      usageBanner.classList.remove('hidden');
      usageBannerText.textContent = '✅ Unlimited analyses';
      usageBannerFill.style.width = '100%';
      usageBannerFill.style.background = '#0D9488';
    } else {
      usageBanner.classList.remove('hidden');
      usageBannerText.textContent = '🔒 Free uses exhausted';
      usageBannerFill.style.width = '100%';
      usageBannerFill.style.background = '#EF4444';
    }

    // Update settings user profile
    const userProfileEl = $('#userProfile');
    const settingsSignInArea = $('#notSignedIn');
    if (userProfileEl && settingsSignInArea) {
      if (isSignedIn && userInfo) {
        userProfileEl.classList.remove('hidden');
        settingsSignInArea.classList.add('hidden');
        const avatarEl = $('#userAvatar');
        const nameEl = $('#userName');
        const emailEl = $('#userEmail');
        if (avatarEl) avatarEl.src = userInfo.photoURL || '';
        if (nameEl) nameEl.textContent = userInfo.displayName || 'User';
        if (emailEl) emailEl.textContent = userInfo.email || '';
      } else {
        userProfileEl.classList.add('hidden');
        settingsSignInArea.classList.remove('hidden');
      }
    }
  }

  // ---- View Management ----
  function showView(viewName) {
    Object.keys(views).forEach((key) => {
      if (views[key]) {
        views[key].classList.toggle('hidden', key !== viewName);
      }
    });
    previousView = viewName;
  }

  // ---- Toast ----
  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 2500);
  }

  // ---- Text Type Chips ----
  let selectedType = 'All';
  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      selectedType = chip.dataset.type || 'All';
    });
  });

  // ---- Analyze Text ----
  async function analyzeText() {
    const text = textInput?.value?.trim();
    if (!text) {
      showToast('Please enter some text to analyze.');
      return;
    }

    const contextPrefix = selectedType !== 'All' ? `[Text type: ${selectedType}] ` : '';
    const fullText = contextPrefix + text;

    showView('loading');

    chrome.runtime.sendMessage(
      { type: 'CONTEXTIFY_ANALYZE', text: fullText },
      async (response) => {
        if (!response) {
          showView('error');
          const errMsg = $('#errorText');
          if (errMsg) errMsg.textContent = 'No response from background. Try reloading the extension.';
          return;
        }

        if (response.error) {
          if (response.error === 'FREE_LIMIT_REACHED') {
            showView('auth');
            return;
          }
          showView('error');
          const errMsg = $('#errorText');
          if (errMsg) errMsg.textContent = response.error;
          return;
        }

        if (response.data) {
          currentResult = response.data;
          displayResult(response.data);
          showView('result');

          // Update analysis count
          const { analysisCount = 0 } = await chrome.storage.sync.get('analysisCount');
          if (analysisCountEl) analysisCountEl.textContent = analysisCount;
        }
      }
    );
  }

  // ---- Display Result ----
  function displayResult(data) {
    // Summary (HTML id: summaryText)
    const summaryEl = $('#summaryText');
    if (summaryEl) summaryEl.textContent = data.summary || 'No summary available.';

    // Risk banner (HTML ids: riskBanner, riskIcon, riskLabel)
    const riskBanner = $('#riskBanner');
    const riskIcon = $('#riskIcon');
    const riskLabel = $('#riskLabel');
    const risk = (data.riskLevel || 'safe').toLowerCase();
    if (riskBanner) {
      riskBanner.className = 'risk-banner risk-banner-' + risk;
    }
    if (riskIcon) {
      const icons = { safe: '✅', caution: '⚠️', warning: '🟠', danger: '🔴' };
      riskIcon.textContent = icons[risk] || '✅';
    }
    if (riskLabel) {
      riskLabel.textContent = risk.charAt(0).toUpperCase() + risk.slice(1);
    }

    // Manipulation score (HTML ids: scoreValue, scoreRing, scoreDesc)
    const scoreEl = $('#scoreValue');
    const scoreRing = $('#scoreRing');
    const scoreDesc = $('#scoreDesc');
    const score = data.manipulationScore || 0;
    if (scoreEl) scoreEl.textContent = score;
    if (scoreDesc) {
      if (score <= 25) scoreDesc.textContent = 'Low risk — looks safe';
      else if (score <= 50) scoreDesc.textContent = 'Moderate — some concerns';
      else if (score <= 75) scoreDesc.textContent = 'High — be cautious';
      else scoreDesc.textContent = 'Very high — proceed with care';
    }
    if (scoreRing) {
      // SVG circle radius is 52 in the HTML
      const radius = 52;
      const circumference = 2 * Math.PI * radius;
      const offset = circumference - (score / 100) * circumference;
      scoreRing.style.strokeDasharray = circumference;
      scoreRing.style.strokeDashoffset = offset;
      if (score <= 25) scoreRing.style.stroke = '#10B981';
      else if (score <= 50) scoreRing.style.stroke = '#F59E0B';
      else if (score <= 75) scoreRing.style.stroke = '#F97316';
      else scoreRing.style.stroke = '#EF4444';
    }

    // Key points (HTML id: keyPointsList)
    const keyPointsEl = $('#keyPointsList');
    if (keyPointsEl && data.keyPoints) {
      keyPointsEl.innerHTML = data.keyPoints
        .map((p) => `<li>${escapeHTML(p)}</li>`)
        .join('');
    }

    // Red flags (HTML id: flagsList)
    const flagsEl = $('#flagsList');
    if (flagsEl && data.flags) {
      if (data.flags.length === 0) {
        flagsEl.innerHTML = '<p class="no-flags">No red flags detected ✅</p>';
      } else {
        flagsEl.innerHTML = data.flags
          .map(
            (f) => `
          <div class="flag-item">
            <div class="flag-header">
              <span class="severity-badge severity-${(f.severity || 'low').toLowerCase()}">${escapeHTML(f.severity || 'low')}</span>
              <span class="type-badge">${escapeHTML(f.type || 'general')}</span>
            </div>
            <p class="flag-text">"${escapeHTML(f.text || '')}"</p>
            <p class="flag-reason">${escapeHTML(f.reason || '')}</p>
          </div>
        `
          )
          .join('');
      }
    }

    // Hidden meanings (HTML id: hiddenList)
    const hiddenEl = $('#hiddenList');
    if (hiddenEl && data.hiddenMeanings) {
      if (data.hiddenMeanings.length === 0) {
        hiddenEl.innerHTML = '<li>None detected</li>';
      } else {
        hiddenEl.innerHTML = data.hiddenMeanings
          .map((m) => `<li>${escapeHTML(m)}</li>`)
          .join('');
      }
    }

    // Tone (HTML id: toneValue)
    const toneEl = $('#toneValue');
    if (toneEl) toneEl.textContent = data.toneAnalysis || 'N/A';

    // Suggested response (HTML id: suggestedText)
    const suggestedEl = $('#suggestedText');
    if (suggestedEl) suggestedEl.textContent = data.suggestedResponse || 'N/A';
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ---- Copy & Share ----
  function formatAnalysisText(data) {
    if (!data) return '';
    let text = `Contextify Analysis\n`;
    text += `══════════════════\n\n`;
    text += `Risk Level: ${data.riskLevel || 'N/A'}\n`;
    text += `Manipulation Score: ${data.manipulationScore || 0}/100\n\n`;
    text += `Summary:\n${data.summary || 'N/A'}\n\n`;
    if (data.keyPoints?.length) {
      text += `Key Points:\n${data.keyPoints.map((p) => `• ${p}`).join('\n')}\n\n`;
    }
    if (data.flags?.length) {
      text += `Red Flags:\n${data.flags.map((f) => `⚠ [${f.severity}] ${f.text} — ${f.reason}`).join('\n')}\n\n`;
    }
    if (data.hiddenMeanings?.length) {
      text += `Hidden Meanings:\n${data.hiddenMeanings.map((m) => `• ${m}`).join('\n')}\n\n`;
    }
    text += `Tone: ${data.toneAnalysis || 'N/A'}\n\n`;
    text += `Suggested Response:\n${data.suggestedResponse || 'N/A'}\n`;
    return text;
  }

  // ---- Event Listeners ----
  if (analyzeBtn) analyzeBtn.addEventListener('click', analyzeText);

  if (textInput) {
    textInput.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        analyzeText();
      }
    });
  }

  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      showView('settings');
    });
  }

  if (settingsBackBtn) {
    settingsBackBtn.addEventListener('click', () => {
      showView('input');
    });
  }

  if (newAnalysisBtn) {
    newAnalysisBtn.addEventListener('click', () => {
      showView('input');
      if (textInput) textInput.value = '';
      currentResult = null;
    });
  }

  if (copyAnalysisBtn) {
    copyAnalysisBtn.addEventListener('click', () => {
      const text = formatAnalysisText(currentResult);
      navigator.clipboard.writeText(text).then(() => showToast('Copied!'));
    });
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const text = formatAnalysisText(currentResult);
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Contextify Analysis', text });
        } else {
          await navigator.clipboard.writeText(text);
          showToast('Copied to clipboard!');
        }
      } catch (e) {
        await navigator.clipboard.writeText(text);
        showToast('Copied to clipboard!');
      }
    });
  }

  if (copySuggested) {
    copySuggested.addEventListener('click', () => {
      if (currentResult?.suggestedResponse) {
        navigator.clipboard.writeText(currentResult.suggestedResponse).then(() => showToast('Response copied!'));
      }
    });
  }

  if (errorRetryBtn) {
    errorRetryBtn.addEventListener('click', () => {
      showView('input');
    });
  }

  if (openOptionsBtn) {
    openOptionsBtn.addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
    });
  }

  // Google Sign-In buttons
  if (googleSignInBtn) {
    googleSignInBtn.addEventListener('click', async () => {
      const success = await doGoogleSignIn();
      if (success) showView('input');
    });
  }

  if (settingsSignInBtn) {
    settingsSignInBtn.addEventListener('click', doGoogleSignIn);
  }

  if (signOutBtn) {
    signOutBtn.addEventListener('click', doSignOut);
  }

  // ---- Theme ----
  async function applyTheme() {
    const { theme = 'system' } = await chrome.storage.sync.get('theme');
    if (theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  // ---- Init ----
  async function init() {
    applyTheme();
    updateAuthUI();

    // Load analysis count
    const { analysisCount = 0 } = await chrome.storage.sync.get('analysisCount');
    if (analysisCountEl) analysisCountEl.textContent = analysisCount;

    // Check for pending result
    const { contextifyResult, contextifyError, contextifyLoading } = await chrome.storage.local.get([
      'contextifyResult',
      'contextifyError',
      'contextifyLoading'
    ]);

    if (contextifyLoading) {
      showView('loading');
    } else if (contextifyResult) {
      currentResult = contextifyResult;
      displayResult(contextifyResult);
      showView('result');
      await chrome.storage.local.remove(['contextifyResult']);
    } else if (contextifyError) {
      if (contextifyError === 'FREE_LIMIT_REACHED') {
        showView('auth');
      } else {
        showView('error');
        const errMsg = $('#errorText');
        if (errMsg) errMsg.textContent = contextifyError;
      }
      await chrome.storage.local.remove(['contextifyError']);
    }
  }

  init();
})();
