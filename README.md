# VocaBridge — Your Voice. Your Choice.

**PS-HEALTH-04: Affordable Assistive Communication Tool for Speech Disabilities**

An affordable, offline-first **Augmentative and Alternative Communication (AAC)** Progressive Web App built with React and Vite. VocaBridge helps people with speech or communication disabilities express needs, thoughts, emotions, and emergencies independently using pictures, symbols, custom photos, dynamic sentence building, text, and local text-to-speech.

---

## Core Features

### Stage 1 — Essential Communication
- **Home Communication Dashboard**: Large, color-coded category cards and immediate one-tap access to **Emergency & Quick Help** phrases (`Help Me`, `Feeling Pain`, `Call Family`, `Need Doctor`, `Not Feeling Well`, `Please Wait`).
- **Picture-Based Communication**: 6 starter categories (`Food & Drink`, `Emotions`, `Health & Body`, `Daily Needs`, `Social`, `Emergency`) with offline-safe custom SVG pictograms.
- **Persistent Speech Bar**: Displays the active message with symbol, live speaking state, **Speak**, **Pause/Resume**, **Stop**, **Repeat**, **Clear**, and **Show Text (Fullscreen)** for noisy rooms or across-the-room reading.
- **Text-to-Speech (Web Speech API)**: Converts tapped or typed messages to spoken output with an optional Web Audio emergency attention chime. Text always displays clearly even if voice synthesis is unavailable.

### Stage 2 — Personalization, Accessibility & Offline Support
- **Custom Vocabulary & Real Photos**: Caregivers can add, edit, or delete phrases, create custom categories, pin phrases to the emergency strip, or upload personal photos (compressed and saved locally inside IndexedDB).
- **Caregiver Panel**: Optional 4-digit PIN lock (unlocked by default so communication is never restricted), JSON backup/restore, and starter pack reset.
- **Accessibility Settings**:
  - Text sizes: `Small`, `Medium`, `Large`, `Extra Large`
  - Button sizes: `Normal`, `Large`, `Extra Large`
  - Color themes: `Calm Light`, `Soft Sand`, `Deep Slate`, and **WCAG AAA `High Contrast`**
  - Adjustable speaking speed (`0.5×`–`1.8×`), pitch, and voice selector
- **Offline-First Architecture**: Powered by **IndexedDB** (`speakeasy_aac_db`), `localStorage` fallback for small settings, a **Service Worker** (`public/sw.js`), and a **PWA manifest** (`public/manifest.json`). Core communication works without internet after the first load.

### Stage 3 — Advanced Capabilities
- **Multilingual Support**: English (`EN`), Telugu (`తెలుగు`), and Hindi (`हिन्दी`) UI labels, starter phrases, and language-aware voice matching.
- **Dynamic Sentence Builder**: Fitzgerald-key color-coded groups (`People`, `Actions`, `Feelings`, `Needs & Things`) that combine symbols into natural sentences and let users save favorite combinations as one-tap phrases.
- **Usage-Based Shortcuts**: Tracks local tap counts to surface a **Frequently Used** strip on the Home Dashboard without needing AI or cloud services.
- **Switch / Auto-Scanning Mode**: Sequentially highlights interactive elements on an adjustable interval (`1.0s`–`4.0s`) and activates the highlighted option via `Space`, `Enter`, or the floating scan bar.
- **Privacy-First Local Data**: Messages stay on the device; communication history can be disabled or cleared anytime.
- **Pilot Usability Evaluation Log**: Caregiver tool with a live stopwatch for recording real, voluntary evaluation sessions (no fabricated data), computing completion rate, average communication time, and average satisfaction, with CSV export.

---

## Project Structure

```text
VocaBridge/
├── frontend/
│   ├── public/
│   │   ├── icon.svg
│   │   ├── manifest.json
│   │   └── sw.js
│   ├── src/
│   │   ├── components/
│   │   ├── data/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── style.css
│   ├── index.html
│   └── vite.config.js
├── backend/
│   ├── data/
│   ├── src/
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── index.js
│   └── dev.js
├── package.json
├── render.yaml
└── vercel.json
```

---

## Running Locally

```bash
npm install
npm run dev:all
```

This starts both the frontend and backend. To run them separately:

```bash
npm run dev
npm run server
```

To build for production and test offline PWA caching:

```bash
npm run build
npm run preview
```

---

## Note on Voices & Offline Testing
Speech synthesis availability depends on the browser and installed operating system voice packs (especially for Telugu and Hindi). When a local voice pack is not installed on a device, VocaBridge displays a polite notice and continues showing the full message clearly on screen.

Reference: [WHO Assistive Technology Data Toolkit](https://www.who.int/tools/ata-toolkit)
