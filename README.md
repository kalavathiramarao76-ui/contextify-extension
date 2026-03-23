<p align="center"><img src="icons/logo.svg" width="128" height="128" alt="Contextify Logo"></p>

# Contextify — AI Text Decoder

![Version](https://img.shields.io/badge/version-1.0.0-f59e0b?style=flat-square)
![License](https://img.shields.io/badge/license-ISC-f59e0b?style=flat-square)
![Chrome](https://img.shields.io/badge/Chrome-Manifest%20V3-f59e0b?style=flat-square&logo=googlechrome&logoColor=white)
![JavaScript](https://img.shields.io/badge/Vanilla-JS-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Llama](https://img.shields.io/badge/Llama%203.3-70B-8b5cf6?style=flat-square)

> Decode any text instantly. Detect manipulation, explain contracts, translate jargon — right-click any text on the web and get an AI-powered trust analysis.

<p align="center">
  <img src="icons/icon128.png" alt="Contextify Icon" width="128" />
</p>

## Features

- :shield: **Manipulation Score (0-100)** — Quantified trust metric for any selected text
- :traffic_light: **Risk Levels** — Four-tier classification: Safe, Caution, Warning, Danger
- :triangular_flag_on_post: **Red Flag Detection** — Identifies manipulative phrases, pressure tactics, and dark patterns
- :detective: **Hidden Meaning Analysis** — Uncovers implied obligations, vague language, and deceptive framing
- :performing_arts: **Tone Analysis** — Detects emotional manipulation, urgency tactics, and authority appeals
- :bulb: **Suggested Responses** — AI-generated counter-responses and clarifying questions
- :computer_mouse: **Right-Click Context Menu** — Select text anywhere, right-click, and analyze instantly
- :speech_balloon: **Floating Tooltip** — Shadow DOM-isolated tooltip overlay that works on any website
- :new_moon: **Dark Mode** — Follows system preference or set manually
- :scroll: **Analysis History** — Review past analyses in the options page
- :closed_lock_with_key: **Privacy-First** — Text sent to Groq API only; nothing stored on any server

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla JavaScript, HTML, CSS |
| Content Script | Shadow DOM (style isolation) |
| AI Model | Groq API, Llama 3.3 70B Versatile |
| Storage | Chrome Storage API (sync) |
| Platform | Chrome Extension (Manifest V3) |

## Installation

1. **Clone the repository**
   ```bash
   git clone <repo-url>
   cd contextify-extension
   ```

2. **Load in Chrome** (no build step required)
   - Navigate to `chrome://extensions/`
   - Enable **Developer mode**
   - Click **Load unpacked** and select the project root folder

3. **Set your Groq API key**
   - Right-click the Contextify icon and select **Options**
   - Enter your Groq API key and save
   - Get a free key at [console.groq.com](https://console.groq.com)

## Usage

### Method 1: Right-Click Context Menu
1. **Select any text** on a webpage — a paragraph, a contract clause, a marketing pitch, a social media post
2. **Right-click** and choose **"Decode with Contextify"**
3. **View the analysis** in the floating tooltip:
   - **Manipulation Score** — 0 (trustworthy) to 100 (highly manipulative)
   - **Risk Level** — Color-coded badge (green/yellow/orange/red)
   - **Red Flags** — Specific manipulative patterns found
   - **Hidden Meanings** — What the text implies but doesn't say
   - **Tone Analysis** — Emotional and persuasion tactics used
   - **Suggested Responses** — How to respond or push back

### Method 2: Popup Interface
1. Click the Contextify icon in your Chrome toolbar
2. Paste text into the textarea
3. Optionally select a text type (Message, Contract, Medical Bill, Email)
4. Click **Analyze**

### Risk Level Guide

| Level | Score | Meaning |
|-------|-------|---------|
| :green_circle: **Safe** | 0-25 | Text is straightforward and trustworthy |
| :yellow_circle: **Caution** | 26-50 | Minor persuasion tactics or vague language |
| :orange_circle: **Warning** | 51-75 | Notable manipulation or misleading elements |
| :red_circle: **Danger** | 76-100 | Highly manipulative, deceptive, or coercive |

## Architecture

```
contextify-extension/
├── icons/
│   ├── icon16.png          # Toolbar icon
│   ├── icon48.png          # Extension management icon
│   ├── icon128.png         # Chrome Web Store icon
│   ├── icon16.svg          # SVG sources
│   ├── icon48.svg
│   └── icon128.svg
├── popup.html              # Popup UI
├── popup.js                # Popup logic
├── popup.css               # Popup styles
├── content.js              # Content script (Shadow DOM tooltip)
├── content.css             # Tooltip styles
├── background.js           # Service worker (context menu, API calls)
├── options.html            # Options page (API key, history)
├── options.js              # Options logic
├── options.css             # Options styles
├── manifest.json           # Chrome Manifest V3 config
└── generate-icons.html     # Icon generation utility
```

## Privacy

- Your text is sent to Groq AI for analysis only
- Your API key is stored locally in Chrome's secure storage (`chrome.storage.sync`)
- No data is sent to any server other than Groq's API
- Analysis history is stored locally in your browser only

## Screenshots

<p align="center">
  <img src="icons/logo.svg" alt="Contextify Logo" width="128" />
</p>

| Icon | Size |
|------|------|
| ![Logo](icons/logo.svg) | SVG Logo |
| ![16px](icons/icon16.png) | 16x16 |
| ![48px](icons/icon48.png) | 48x48 |
| ![128px](icons/icon128.png) | 128x128 |

## License

ISC
