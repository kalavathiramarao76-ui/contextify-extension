// Contextify — Background Service Worker (Manifest V3)

const API_URL = 'https://contextify-v2-api.vercel.app/api/analyze';
const MODEL = 'gpt-oss:120b';
const FREE_LIMIT = 3;

const SYSTEM_PROMPT = `You are Contextify AI. Analyze the given text thoroughly and return ONLY valid JSON (no markdown, no code fences). The JSON must have this exact structure:
{
  "summary": "A clear, plain-English explanation of what this text actually says and means. Write as if explaining to a friend.",
  "riskLevel": "safe|caution|warning|danger",
  "manipulationScore": 0-100,
  "flags": [
    {
      "text": "exact quoted text from the input that is flagged",
      "reason": "why this is concerning",
      "severity": "low|medium|high|critical",
      "type": "manipulation|legal|financial|emotional|deception|pressure|ambiguity"
    }
  ],
  "keyPoints": ["array of the most important takeaways"],
  "hiddenMeanings": ["things the text implies but doesn't explicitly state"],
  "toneAnalysis": "Description of the overall tone (e.g., 'Formal and authoritative with subtle urgency')",
  "suggestedResponse": "A suggested response or action the reader should take"
}

Rules:
- manipulationScore: 0 = completely transparent, 100 = highly manipulative
- riskLevel: safe (0-25), caution (26-50), warning (51-75), danger (76-100)
- Always find at least one key point
- If text is benign, say so clearly with a low score
- Be thorough but concise
- Focus on what matters to the reader`;

// Check if user can use the API (free limit or signed in)
async function checkUsageAllowed() {
  const { usageCount = 0, isSignedIn = false } = await chrome.storage.local.get(['usageCount', 'isSignedIn']);
  if (usageCount >= FREE_LIMIT && !isSignedIn) {
    return { allowed: false, usageCount, isSignedIn };
  }
  return { allowed: true, usageCount, isSignedIn };
}

// Increment usage count (only if not signed in)
async function incrementUsage() {
  const { isSignedIn = false } = await chrome.storage.local.get('isSignedIn');
  if (!isSignedIn) {
    const { usageCount = 0 } = await chrome.storage.local.get('usageCount');
    await chrome.storage.local.set({ usageCount: usageCount + 1 });
  }
}

// Create context menu on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'contextify-decode',
    title: 'Decode with Contextify',
    contexts: ['selection']
  });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'contextify-decode' && info.selectionText) {
    const text = info.selectionText.trim();
    if (!text) return;

    // Check usage limit
    const usage = await checkUsageAllowed();
    if (!usage.allowed) {
      await chrome.storage.local.set({
        contextifyInput: text,
        contextifyLoading: false,
        contextifyResult: null,
        contextifyError: 'FREE_LIMIT_REACHED'
      });
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'CONTEXTIFY_ERROR',
          error: 'Free trial complete. Open Contextify to sign in with Google for unlimited access.'
        });
      } catch (e) {}
      return;
    }

    // Store the text and set loading state
    await chrome.storage.local.set({
      contextifyInput: text,
      contextifyLoading: true,
      contextifyResult: null,
      contextifyError: null
    });

    // Notify content script to show loading tooltip
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'CONTEXTIFY_LOADING',
        text: text
      });
    } catch (e) {
      // Content script might not be loaded
    }

    // Call API
    const result = await analyzeText(text);

    if (result.error) {
      await chrome.storage.local.set({
        contextifyLoading: false,
        contextifyError: result.error
      });
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'CONTEXTIFY_ERROR',
          error: result.error
        });
      } catch (e) {}
    } else {
      await chrome.storage.local.set({
        contextifyLoading: false,
        contextifyResult: result.data
      });

      // Increment usage count
      await incrementUsage();

      // Increment analysis count
      const { analysisCount = 0 } = await chrome.storage.sync.get('analysisCount');
      await chrome.storage.sync.set({ analysisCount: analysisCount + 1 });

      // Save to history
      await saveToHistory(text, result.data);

      // Notify content script
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'CONTEXTIFY_RESULT',
          result: result.data
        });
      } catch (e) {}
    }
  }
});

// Handle messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CONTEXTIFY_ANALYZE') {
    (async () => {
      // Check usage limit
      const usage = await checkUsageAllowed();
      if (!usage.allowed) {
        sendResponse({ error: 'FREE_LIMIT_REACHED' });
        return;
      }

      const result = await analyzeText(message.text);
      if (!result.error) {
        await incrementUsage();
        const { analysisCount = 0 } = await chrome.storage.sync.get('analysisCount');
        await chrome.storage.sync.set({ analysisCount: analysisCount + 1 });
        await saveToHistory(message.text, result.data);
      }
      sendResponse(result);
    })();
    return true; // Keep message channel open for async response
  }

  if (message.type === 'CONTEXTIFY_SIGN_IN') {
    (async () => {
      await chrome.storage.local.set({
        isSignedIn: true,
        userInfo: message.userInfo || {}
      });
      sendResponse({ success: true });
    })();
    return true;
  }

  if (message.type === 'CONTEXTIFY_SIGN_OUT') {
    (async () => {
      await chrome.storage.local.set({
        isSignedIn: false,
        userInfo: null
      });
      sendResponse({ success: true });
    })();
    return true;
  }

  if (message.type === 'CONTEXTIFY_GET_AUTH_STATUS') {
    (async () => {
      const { isSignedIn = false, usageCount = 0, userInfo = null } = await chrome.storage.local.get(['isSignedIn', 'usageCount', 'userInfo']);
      sendResponse({ isSignedIn, usageCount, userInfo });
    })();
    return true;
  }
});

async function analyzeText(text) {
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: text }
        ],
        temperature: 0.3,
        max_tokens: 2048
      })
    });

    if (!response.ok) {
      const errBody = await response.text();
      if (response.status === 429) {
        return { error: 'Rate limit exceeded. Please wait a moment and try again.' };
      }
      return { error: `API error (${response.status}): ${errBody}` };
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return { error: 'No response from AI. Please try again.' };
    }

    // Strip markdown code fences if present
    let jsonStr = content.trim();
    const fenceMatch = jsonStr.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\s*```$/);
    if (fenceMatch) {
      jsonStr = fenceMatch[1].trim();
    }

    const parsed = JSON.parse(jsonStr);
    return { data: parsed };
  } catch (err) {
    if (err instanceof SyntaxError) {
      return { error: 'Failed to parse AI response. Please try again.' };
    }
    return { error: `Network error: ${err.message}` };
  }
}

async function saveToHistory(inputText, result) {
  try {
    const { analysisHistory = [] } = await chrome.storage.local.get('analysisHistory');
    analysisHistory.unshift({
      id: Date.now(),
      inputText: inputText.substring(0, 500),
      result,
      timestamp: new Date().toISOString()
    });
    // Keep only last 50 analyses
    if (analysisHistory.length > 50) {
      analysisHistory.length = 50;
    }
    await chrome.storage.local.set({ analysisHistory });
  } catch (e) {
    console.error('Failed to save history:', e);
  }
}
