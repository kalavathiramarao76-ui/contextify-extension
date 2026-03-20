# Contextify — AI Text Decoder

A Chrome extension that instantly decodes any text using AI. Detect manipulation, explain contracts, translate jargon, and analyze tone — all from your browser.

## Features

- **Right-click to decode** — Select any text on any webpage, right-click, and choose "Decode with Contextify"
- **Popup interface** — Click the extension icon to paste and analyze any text
- **AI-powered analysis** — Powered by Groq's Llama 3.3 70B model for fast, accurate results
- **Manipulation detection** — Get a 0-100 manipulation score with detailed breakdown
- **Red flag identification** — Flagged text with severity ratings and explanations
- **Hidden meaning detection** — Uncover what text implies but doesn't say
- **Tone analysis** — Understand the emotional intent behind text
- **Suggested responses** — Get AI-suggested replies or actions
- **Dark mode** — Follows system preference or set manually
- **Analysis history** — Review past analyses in the options page
- **Privacy-first** — Text is sent to Groq API only; nothing stored on any server

## Installation

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select the `contextify-extension` folder
5. Click the Contextify icon in your toolbar
6. Go to Settings (gear icon) and enter your Groq API key

## Getting a Groq API Key

1. Visit [console.groq.com](https://console.groq.com)
2. Sign up for a free account
3. Create an API key
4. Paste it into Contextify settings

## Usage

### Method 1: Right-click context menu
1. Select text on any webpage
2. Right-click the selection
3. Click "Decode with Contextify"
4. See the floating tooltip with results, or open the full popup

### Method 2: Popup interface
1. Click the Contextify icon in your Chrome toolbar
2. Paste text into the textarea
3. Optionally select a text type (Message, Contract, Medical Bill, Email)
4. Click "Analyze"

## Tech Stack

- Manifest V3
- Vanilla JavaScript (no frameworks)
- Pure CSS (no external libraries)
- Groq API with Llama 3.3 70B Versatile
- Chrome Storage API for secure key management

## Screenshots

*Screenshots placeholder — load the extension and try it out!*

## Privacy

- Your text is sent to Groq AI for analysis
- Your API key is stored locally in Chrome's secure storage (`chrome.storage.sync`)
- No data is sent to any server other than Groq's API
- Analysis history is stored locally in your browser only
