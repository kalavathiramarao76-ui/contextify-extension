// Contextify — Background Service Worker (Manifest V3)

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'llama-3.3-70b-versatile';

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
    analyzeText(message.text).then(async (result) => {
      if (!result.error) {
        const { analysisCount = 0 } = await chrome.storage.sync.get('analysisCount');
        await chrome.storage.sync.set({ analysisCount: analysisCount + 1 });
        await saveToHistory(message.text, result.data);
      }
      sendResponse(result);
    });
    return true; // Keep message channel open for async response
  }
});

async function analyzeText(text) {
  try {
    const { groqApiKey } = await chrome.storage.sync.get('groqApiKey');

    if (!groqApiKey) {
      return { error: 'API key not set. Open Settings to add your Groq API key.' };
    }

    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${groqApiKey}`
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: text }
        ],
        temperature: 0.3,
        max_tokens: 2048,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const errBody = await response.text();
      if (response.status === 401) {
        return { error: 'Invalid API key. Please check your Groq API key in Settings.' };
      }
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

    const parsed = JSON.parse(content);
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
