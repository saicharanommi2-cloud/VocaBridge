# VocaBridge AAC — Complete Implementation, UI/UX, Database & Auth Blueprint

> **Purpose:** A practical, codebase-specific guide to upgrading **VocaBridge** (`vocabridge-aac` v1.0.0) with high-impact AAC features, a best-in-class UI/UX redesign, a lightweight database with offline-first sync, and secure login/authentication — without ever breaking instant offline communication.

---

## Table of Contents

1. [Current Codebase Audit](#1-current-codebase-audit)
2. [Recommended Features to Implement](#2-recommended-features-to-implement)
3. [Best UI & UX Redesign Plan](#3-best-ui--ux-redesign-plan)
4. [Small Database Architecture & Schema](#4-small-database-architecture--schema)
5. [Login & Authentication Architecture](#5-login--authentication-architecture)
6. [Offline-First Sync Strategy](#6-offline-first-sync-strategy)
7. [Recommended Tech Stack & Folder Structure](#7-recommended-tech-stack--folder-structure)
8. [API Endpoints Reference](#8-api-endpoints-reference)
9. [Security, Privacy & Accessibility Checklist](#9-security-privacy--accessibility-checklist)
10. [Phased Implementation Roadmap](#10-phased-implementation-roadmap)

---

## 1. Current Codebase Audit

### What You Already Have (Strengths)
- **Stack:** React `19.1.0`, Vite `6.3.5`, `lucide-react` `0.511.0`, pure CSS design tokens (`src/style.css`).
- **Offline-first foundation:** IndexedDB storage (`src/services/database.js`) with 5 object stores (`categories`, `vocabulary`, `settings`, `history`, `evaluations`) + `localStorage` fallback, manual Service Worker (`public/sw.js`), and PWA manifest (`public/manifest.json`).
- **Starter content (`src/data/vocabulary.js`):** 6 categories, 38 starter phrases (6 flagged `isEmergency`), 4 Fitzgerald-key sentence groups with 27 words, 7 pilot usability evaluation tasks.
- **Multilingual support (`src/data/translations.js`):** English (`en`), Telugu (`te`), and Hindi (`hi`) UI labels, phrases, and voice matching.
- **Accessibility already built:** 4 themes (`calm`, `sand`, `slate`, `contrast`), 4 text sizes, 3 button sizes, Web Speech API controls, emergency chime (Web Audio API), haptic vibration, auto-scanning switch mode, and fullscreen "Show Text" mode.
- **Caregiver tools (`src/pages/Caregiver.jsx`):** Custom phrase CRUD, compressed photo upload (360px JPEG Data URL), custom categories, JSON backup/restore, reset to defaults, and honest usability evaluation logger with CSV export.

### Gaps & Opportunities Found in the Code
| Area | Current State | Impact / Opportunity |
|---|---|---|
| **Authentication** | Plaintext 4-digit `caregiverPin` stored in IndexedDB (`settings.caregiverPin`) | No real user accounts, no cloud sync across devices, no password hashing, no forgot-PIN recovery |
| **Database / Sync** | Local-only IndexedDB (`speakeasy_aac_db` — legacy name) | If a phone breaks or browser data clears, all custom photos & phrases are lost unless manually backed up |
| **Legacy naming** | `speakeasy_aac_db` and `speakeasy_*` localStorage keys in `src/services/database.js` | Should migrate cleanly to `vocabridge_aac_db` during the next DB version bump |
| **Navigation density** | 6 nav items in desktop topbar (+ status chip + scan toggle + 3 language pills) and 6 items in mobile bottom bar | Crowded on 360px mobile screens and narrow laptops; best practice is ≤ 5 primary bottom tabs |
| **Service Worker** | Manual `public/sw.js` only pre-caches 4 shell files (`/`, `/index.html`, `/manifest.json`, `/icon.svg`) | Hashed Vite JS/CSS assets are cached lazily after first visit; upgrading to `vite-plugin-pwa` (Workbox) guarantees full offline first load |
| **Regional TTS voices** | Depends on OS-installed Telugu/Hindi voices | Many devices lack Telugu/Hindi voices — adding **caregiver-recorded voice clips** solves this 100% offline |
| **Code maintainability** | `src/style.css` is ~3,200 lines in one file; `src/pages/Caregiver.jsx` is ~952 lines | Splitting CSS by concern and breaking `Caregiver.jsx` into tab components speeds up development |
| **Data safety** | `importAllData` replaces all categories/vocabulary in a single clear-and-put | No merge option, no conflict handling, no per-user isolation for multi-profile tablets/clinics |

---

## 2. Recommended Features to Implement

Prioritized by **real-world AAC value**, **effort**, and **offline compatibility**.

### Priority P0 — Must-Have Upgrades (High Impact)
1. **Caregiver Real-Voice Recording (Audio Clips per Phrase)**
   - Record a short 2–5 second voice clip (`MediaRecorder` API → compressed WebM/Opus or MP3 stored locally + synced to DB storage) for any phrase.
   - Solves missing Telugu/Hindi device TTS voices and provides a warm, familiar family voice instead of robotic synthesis.
   - Automatic fallback chain: `Custom Recorded Audio` → `Local Web Speech API` → `Large High-Contrast Screen Display`.
2. **Interactive Body Pain Map**
   - Dedicated quick modal/page showing a simple front/back body outline.
   - User taps a body region (Head, Throat, Chest, Stomach, Back, Arm, Leg) + severity face scale (`Mild 1–2`, `Moderate 3`, `Severe 4–5`).
   - Immediately builds & speaks: *"I have severe pain in my stomach."* (in EN / TE / HI).
3. **One-Tap Emergency SOS Card**
   - Fixed floating or top-pinned SOS button accessible from **every screen** (optional hold-to-confirm or double-tap to prevent accidental triggers).
   - Plays loud chime, shows fullscreen high-contrast alert with user's **Medical Info Card** (name, allergies, blood group, conditions, caregiver phone number), and offers quick `tel:` / `sms:` buttons.
   - Optional SMS pre-filled with GPS location when online.
4. **Multi-Profile Support & Account Sync**
   - One caregiver account can manage **multiple learner/patient profiles** (e.g., family member, clinic/therapy school with 10 users).
   - Each profile has its own vocabulary, photos, voice settings, language, theme, and history.
5. **Quick Favorites / Pinned Strip & Custom Card Reordering**
   - Star/pin important phrases directly to the Home screen (`isPinned` flag).
   - Drag-and-drop (plus accessible Up/Down arrow buttons) to reorder categories and cards inside Caregiver Mode.

### Priority P1 — Smart & Daily Living Features
6. **Smart Word Prediction & Quick Replies in Type & Speak**
   - Offline n-gram/frequency prefix predictor learned from the user's own local phrase history + starter dictionary.
   - Displays 4–6 large tap-to-complete chips right above the keyboard/textarea to drastically reduce typing effort.
7. **Visual Daily Routine / Schedule & Now-Next Board**
   - Simple timeline cards (*Morning Medicine → Breakfast → Therapy → Rest*).
   - Caregivers check off or set gentle visual reminders/timers. Ideal for autism, stroke recovery, and pediatric AAC users.
8. **First-Run Setup Wizard (Onboarding)**
   - 3-step friendly onboarding shown only once on first launch:
     1. Choose Language (`English / తెలుగు / हिन्दी`) & Display Name
     2. Pick Comfort Theme & Button Size (live preview)
     3. Choose Access Mode: **Continue as Guest (No Login)** or **Sign In / Create Account to Sync**
9. **Bilingual Card Mode (Dual-Language Labels)**
   - Optional toggle to show **primary language large + English/secondary language small underneath** (huge help when patient speaks Telugu/Hindi and hospital staff reads English).
10. **Printable Communication Board (PDF / Print CSS)**
    - One-click `@media print` grid layout so caregivers can print a laminated backup card sheet for bedside/shower/emergency power outages.

### Priority P2 — Advanced Accessibility & Delight
11. **Dwell-to-Select (Eye/Head-Tracking Friendly)**
    - Hover/focus over a button for `0.8s–2.5s` with a smooth radial progress ring to automatically tap it. Works great with standard mice, head-mice, and gaze trackers.
12. **Two-Switch Scanning Mode**
    - Upgrade existing auto-scan with manual Step (`Space`) + Select (`Enter`) two-switch scanning and **row-column scanning** for large grids.
13. **Conversational Alert / "I'm Typing..." Indicator**
    - When typing a long message in `Type & Speak`, a one-tap *"Hold on, I am typing my reply"* chime/banner keeps conversation partners patient.
14. **Visual Timer & Breathing Calm Tool**
    - Simple calming countdown ring + 4-4-4 breathing prompt for stressful or sensory-overload moments.
15. **ARASAAC / Open Symbol Pack Browser (Optional Online Import)**
    - Caregivers can search and import free Creative Commons AAC symbols when online, then cache them locally for 100% offline use.

### Suggested Feature Comparison Matrix
| Feature | Priority | Effort | Works Offline? | Needs Backend DB? |
|---|---|---|---|---|
| Voice clip recording per phrase | P0 | Medium | Yes (IndexedDB/Blob) | Optional (for cloud sync) |
| Interactive Body Pain Map | P0 | Small–Medium | Yes | No |
| Emergency SOS + Medical Card | P0 | Small | Yes (SMS/GPS need cell) | Optional (sync contacts) |
| Multi-Profile + Cloud Sync | P0 | Large | Yes (local cache) | Yes |
| Favorites / Pin + Reorder | P0 | Small | Yes | Optional |
| Offline Word Prediction | P1 | Medium | Yes | No |
| Daily Routine / Now-Next Board | P1 | Medium | Yes | Optional |
| 3-Step Onboarding Wizard | P1 | Small | Yes | No |
| Bilingual Dual-Label Cards | P1 | Small | Yes | No |
| Printable Board (`@media print`) | P1 | Small | Yes | No |
| Dwell-to-Select Mode | P2 | Small–Medium | Yes | No |
| Row-Column / 2-Switch Scan | P2 | Medium | Yes | No |
| "I'm Typing" Alert Button | P2 | Tiny | Yes | No |
| Calming Visual Timer | P2 | Small | Yes | No |

---

## 3. Best UI & UX Redesign Plan

### 3.1 Core UX Principles for AAC
1. **Zero Friction to Speak:** Never put login walls, popups, or tooltips between opening the app and tapping a communication card.
2. **Motor-Consistency ("Muscle Memory"):** Keep Emergency, Yes/No, and pinned core words in **fixed grid positions** — don't randomly shuffle cards.
3. **Cognitive Calm:** Generous whitespace, clear visual hierarchy, soft neutral backgrounds, and color-coding reserved for **meaning** (Fitzgerald Key / categories), not decoration.
4. **WCAG 2.2 AA / AAA Targets:** Minimum touch target `48×48px` (default `64–96px` on AAC cards), minimum contrast `4.5:1` (`calm`/`sand`/`slate`) and `7:1+` (`contrast`), and full `prefers-reduced-motion` support.

### 3.2 Navigation Decluttering (Fixes Crowded Header & Bottom Bar)
**Current issue:** 6 tabs on mobile bottom nav + 3 utility controls in the topbar.

**Recommended Layout:**
- **Desktop / Tablet Topbar (Left → Right):**
  - Brand logo + active profile avatar pill (opens quick Profile / Sign-In drawer)
  - Primary nav (4–5 pills max): `Home`, `Board`, `Builder`, `Type`, `More` (or keep 5: `Home`, `Board`, `Builder`, `Type`, `Caregiver`)
  - Compact utility cluster: `Sync/Offline Dot`, `SOS Button` (red subtle pill), `Settings Gear` icon
  - Move `Language Switcher` and `Scan Mode` toggle into a quick-access popover menu + `Settings` (saves ~220px of header space)
- **Mobile Bottom Navigation (Strictly 5 items, ≥ 56px tall):**
  1. `Home`
  2. `Board`
  3. `Builder`
  4. `Type`
  5. `Menu` (bottom sheet containing `Settings`, `Caregiver`, `Pain Map`, `Language`, `Scan Mode`, `Account / Sync`)

### 3.3 Visual Design System Upgrade
```css
/* Proposed Token Structure — split into src/styles/tokens.css */
:root {
  /* Typography: pair clean UI font with Indic script support */
  --font-display: 'Plus Jakarta Sans', 'Noto Sans Telugu', 'Noto Sans Devanagari', system-ui, sans-serif;
  --font-sans: 'Inter', 'Noto Sans Telugu', 'Noto Sans Devanagari', system-ui, sans-serif;

  /* Spacing scale (8pt grid) */
  --space-1: 4px;   --space-2: 8px;   --space-3: 12px;
  --space-4: 16px;  --space-5: 24px;  --space-6: 32px;

  /* Radii & tactile depth */
  --radius-card: 20px;
  --radius-pill: 999px;
  --card-press-offset: 2px;

  /* Sync / Status colors */
  --status-synced: #16a34a;
  --status-syncing: #2563eb;
  --status-offline: #d97706;
  --status-error: #dc2626;
}
```
- **Color-coded Fitzgerald Key System (keep consistent across Board + Builder):**
  - People/Pronouns: Warm Yellow (`#FEF3C7` / `#B45309`)
  - Actions/Verbs: Soft Green (`#DCFCE7` / `#15803D`)
  - Feelings/Descriptors: Calm Blue (`#DBEAFE` / `#1D4ED8`)
  - Needs/Objects: Soft Orange (`#FFEDD5` / `#C2410C`)
  - Social/Polite: Soft Indigo (`#EEF2FF` / `#4338CA`)
  - Emergency/Health: Crisp Red (`#FEE2E2` / `#DC2626`)
- **Typography:** Load Google Fonts locally/cached via PWA or system fallbacks (`Noto Sans Telugu` & `Noto Sans Devanagari` ensure Telugu/Hindi glyphs never clip or look thin).
- **Theme enhancements:** Add `system` (auto Light/Dark via `prefers-color-scheme`) alongside your existing `Calm Light`, `Soft Sand`, `Deep Slate`, and `High Contrast (AAA)`.

### 3.4 Key Screen-by-Screen UX Improvements
- **Persistent Speech Bar:**
  - Make it **sticky** at top on scroll with subtle backdrop blur so users can always see/replay what they're saying.
  - Add a **speaking waveform / progress pulse** while audio plays.
  - In chain mode, show tappable **word chips with remove (`×`)** instead of flat concatenated text.
  - Add a one-tap **Save as Favorite** heart icon right on the Speech Bar.
- **Home Dashboard:**
  - Show a compact **Daily Greeting + Sync Status Pill** (e.g., *"Synced 2m ago"* or *"Offline — changes saved locally"*).
  - Keep **Emergency Strip** high contrast, single row scrollable on mobile, 3–6 columns on desktop.
  - Add a quick **Medical / Pain Map** tile next to `Sentence Builder` and `Type & Speak`.
  - Allow switching between **Pinned Favorites** and **Most Used** with one segmented toggle.
- **Communication Board (`Board`):**
  - Sticky search + category chip bar.
  - Replace tiny `+` corner button with a clear, generous `44×44px` corner tap target (prevents mis-taps for users with motor tremor).
  - Subtle `active:scale(0.97)` tactile press animation + gentle highlight ring on the last-spoken card.
- **Type & Speak:**
  - Place **Yes / No / Maybe / Wait** as a bold 4-tile grid with distinct icons & colors.
  - Add **predictive word bar** directly above the input area.
  - Add **"I'm typing..."** button to keep listeners waiting patiently.
- **Caregiver Panel:**
  - Split the 952-line `Caregiver.jsx` into clean modular tabs:
    - `VocabManager.jsx` (list, search, filter, reorder, inline edit drawer)
    - `CategoryManager.jsx`
    - `ProfileManager.jsx` (multi-user switcher, medical card, emergency contacts)
    - `UsabilityLog.jsx` (keep your honest stopwatch + CSV export)
    - `SyncBackupPanel.jsx` (cloud sync status, JSON export/merge-import, conflict log, Caregiver PIN)
  - Use a clean **Toast notification system** (bottom-center, auto-dismiss, ARIA `role="status"`) instead of inline text that shifts layout.
- **Global Empty, Loading & Error States:**
  - Skeleton shimmer cards during initial profile sync (never a blank screen).
  - Friendly illustrated empty states with a single clear CTA (*"Add your first phrase"*).
  - Actionable error banners with `Retry` button and reassurance (*"Your offline board still works normally"*).

### 3.5 Micro-Interactions & Reduced Motion
- Smooth card tap press + speaking border glow + radial ring for Dwell mode.
- Page transition fade (`150ms ease-out`).
- Wrap **all** non-essential animations inside `@media (prefers-reduced-motion: reduce)` so sensitive users experience zero motion.

---

## 4. Small Database Architecture & Schema

### 4.1 Best Lightweight Database Options (Comparison)

| Option | DB Engine | Built-In Auth? | Hosting / Cost | Best For |
|---|---|---|---|---|
| **Option A (Recommended): Supabase** | PostgreSQL (small managed DB, 500MB free) | Yes (Email, Magic Link, Google OAuth, RLS) | Free tier, zero server to maintain | Fastest path to real Auth + DB + File Storage (photos/audio) + offline sync |
| **Option B (Tiny SQL File): Node/Express + SQLite / Turso (libSQL)** | Single-file SQLite (`vocabridge.db`) or edge Turso | No (build with Lucia / Better Auth / bcrypt + JWT) | Free local file / Turso generous free tier | Full backend ownership, tiny self-contained `.db` file, ideal for college/capstone demos |
| **Option C: Firebase (Firestore)** | NoSQL Document DB | Yes (Firebase Auth) | Free Spark tier | Very fast prototyping, built-in offline cache SDK, less ideal for relational reporting |

> **Recommendation:**
> - For **speed, security, real photo/voice storage, and zero DevOps** → choose **Supabase (Option A)**.
> - For **a self-hosted small local SQL database you can open/inspect directly** (great for academic/hackathon presentations) → choose **Express + SQLite (`better-sqlite3` or Turso/libSQL) (Option B)**.
>
> The SQL schema below works with **both** SQLite/Turso and PostgreSQL (minor type notes included).

### 4.2 Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ PROFILES : manages
    USERS ||--o{ SESSIONS : holds
    PROFILES ||--o| USER_SETTINGS : configures
    PROFILES ||--o{ CATEGORIES : owns
    PROFILES ||--o{ VOCABULARY : owns
    CATEGORIES ||--o{ VOCABULARY : groups
    PROFILES ||--o{ HISTORY : records
    PROFILES ||--o{ EMERGENCY_CONTACTS : lists
    PROFILES ||--o{ ROUTINES : schedules
    PROFILES ||--o{ EVALUATIONS : logs

    USERS {
        text id PK
        text email UK
        text password_hash
        text role "caregiver | clinician | admin"
        text full_name
        text avatar_url
        text caregiver_pin_hash
        boolean email_verified
        timestamp created_at
        timestamp updated_at
    }

    SESSIONS {
        text id PK
        text user_id FK
        text refresh_token_hash
        timestamp expires_at
        timestamp created_at
    }

    PROFILES {
        text id PK
        text owner_user_id FK
        text display_name
        text preferred_language "en | te | hi"
        text blood_group
        text allergies
        text medical_notes
        boolean is_default
        timestamp created_at
        timestamp updated_at
    }

    USER_SETTINGS {
        text profile_id PK, FK
        text theme "calm | sand | slate | contrast | system"
        text text_size "small | medium | large | xlarge"
        text button_size "normal | large | xlarge"
        real speech_rate
        real speech_pitch
        text voice_uri
        boolean auto_speak
        boolean dual_language
        boolean haptics_enabled
        boolean emergency_tone
        boolean save_history
        boolean scan_mode
        integer scan_interval_ms
        integer dwell_ms
        integer sync_version
        timestamp updated_at
    }

    CATEGORIES {
        text id PK
        text profile_id FK
        text name_en
        text name_te
        text name_hi
        text icon
        text color
        text bg
        text border_color
        integer sort_order
        boolean is_system
        boolean is_deleted
        timestamp updated_at
    }

    VOCABULARY {
        text id PK
        text profile_id FK
        text category_id FK
        text label_en
        text label_te
        text label_hi
        text phrase_en
        text phrase_te
        text phrase_hi
        text icon
        text image_url
        text audio_url
        boolean is_emergency
        boolean is_pinned
        integer usage_count
        integer sort_order
        boolean is_deleted
        timestamp updated_at
    }

    EMERGENCY_CONTACTS {
        text id PK
        text profile_id FK
        text name
        text relationship
        text phone
        boolean is_primary
        integer sort_order
    }

    HISTORY {
        text id PK
        text profile_id FK
        text spoken_text
        text language
        text icon
        boolean is_emergency
        timestamp created_at
    }

    ROUTINES {
        text id PK
        text profile_id FK
        text title
        text time_slot
        text icon
        boolean completed
        integer sort_order
        timestamp updated_at
    }

    EVALUATIONS {
        text id PK
        text profile_id FK
        text participant
        text role
        text task
        boolean completed
        real duration_sec
        integer taps
        integer satisfaction
        text notes
        timestamp created_at
    }
```

### 4.3 Complete SQL Schema (`schema.sql` — SQLite / PostgreSQL Compatible)

```sql
-- =====================================================================
-- VocaBridge AAC — Small Relational Database Schema
-- Works in SQLite / Turso as-is.
-- For PostgreSQL / Supabase: replace TEXT timestamps with TIMESTAMPTZ,
-- INTEGER booleans (0/1) with BOOLEAN, and add Row Level Security (RLS).
-- =====================================================================

CREATE TABLE users (
  id                  TEXT PRIMARY KEY,              -- UUID v4
  email               TEXT NOT NULL UNIQUE,
  password_hash       TEXT,                          -- NULL for OAuth-only users
  role                TEXT NOT NULL DEFAULT 'caregiver'
                      CHECK (role IN ('caregiver', 'clinician', 'admin')),
  full_name           TEXT NOT NULL DEFAULT '',
  avatar_url          TEXT,
  caregiver_pin_hash  TEXT,                          -- Argon2/bcrypt hash (never plaintext!)
  email_verified      INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash  TEXT NOT NULL,
  device_label        TEXT,
  expires_at          TEXT NOT NULL,
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE profiles (
  id                  TEXT PRIMARY KEY,
  owner_user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name        TEXT NOT NULL,
  preferred_language  TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te', 'hi')),
  blood_group         TEXT,
  allergies           TEXT,
  medical_notes       TEXT,
  is_default          INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_settings (
  profile_id          TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  theme               TEXT NOT NULL DEFAULT 'calm',
  text_size           TEXT NOT NULL DEFAULT 'medium',
  button_size         TEXT NOT NULL DEFAULT 'large',
  speech_rate         REAL NOT NULL DEFAULT 0.9,
  speech_pitch        REAL NOT NULL DEFAULT 1.0,
  voice_uri           TEXT DEFAULT '',
  auto_speak          INTEGER NOT NULL DEFAULT 1,
  dual_language       INTEGER NOT NULL DEFAULT 0,
  haptics_enabled     INTEGER NOT NULL DEFAULT 1,
  emergency_tone      INTEGER NOT NULL DEFAULT 1,
  save_history        INTEGER NOT NULL DEFAULT 1,
  scan_mode           INTEGER NOT NULL DEFAULT 0,
  scan_interval_ms    INTEGER NOT NULL DEFAULT 2200,
  dwell_ms            INTEGER NOT NULL DEFAULT 0,    -- 0 = disabled
  sync_version        INTEGER NOT NULL DEFAULT 1,
  updated_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categories (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name_en             TEXT NOT NULL,
  name_te             TEXT NOT NULL DEFAULT '',
  name_hi             TEXT NOT NULL DEFAULT '',
  icon                TEXT NOT NULL DEFAULT 'star',
  color               TEXT NOT NULL DEFAULT '#0F766E',
  bg                  TEXT NOT NULL DEFAULT '#F0FDFA',
  border_color        TEXT NOT NULL DEFAULT '#14B8A6',
  sort_order          INTEGER NOT NULL DEFAULT 99,
  is_system           INTEGER NOT NULL DEFAULT 0,
  is_deleted          INTEGER NOT NULL DEFAULT 0,    -- Soft delete for offline sync!
  updated_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vocabulary (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_id         TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  label_en            TEXT NOT NULL,
  label_te            TEXT NOT NULL DEFAULT '',
  label_hi            TEXT NOT NULL DEFAULT '',
  phrase_en           TEXT NOT NULL,
  phrase_te           TEXT NOT NULL DEFAULT '',
  phrase_hi           TEXT NOT NULL DEFAULT '',
  icon                TEXT NOT NULL DEFAULT 'message',
  image_url           TEXT,                          -- Object storage URL (or null if SVG)
  audio_url           TEXT,                          -- Caregiver recorded clip URL
  is_emergency        INTEGER NOT NULL DEFAULT 0,
  is_pinned           INTEGER NOT NULL DEFAULT 0,
  usage_count         INTEGER NOT NULL DEFAULT 0,
  sort_order          INTEGER NOT NULL DEFAULT 99,
  is_deleted          INTEGER NOT NULL DEFAULT 0,    -- Soft delete for offline sync!
  updated_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE emergency_contacts (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  relationship        TEXT NOT NULL DEFAULT '',
  phone               TEXT NOT NULL,
  is_primary          INTEGER NOT NULL DEFAULT 0,
  sort_order          INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE history (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  spoken_text         TEXT NOT NULL,
  language            TEXT NOT NULL DEFAULT 'en',
  icon                TEXT DEFAULT 'message',
  is_emergency        INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE routines (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  time_slot           TEXT NOT NULL,                 -- e.g. "08:00"
  icon                TEXT NOT NULL DEFAULT 'clock',
  completed           INTEGER NOT NULL DEFAULT 0,
  sort_order          INTEGER NOT NULL DEFAULT 1,
  updated_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE evaluations (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  participant         TEXT NOT NULL,
  role                TEXT NOT NULL,
  task                TEXT NOT NULL,
  completed           INTEGER NOT NULL DEFAULT 1,
  duration_sec        REAL NOT NULL DEFAULT 0,
  taps                INTEGER NOT NULL DEFAULT 1,
  satisfaction        INTEGER NOT NULL CHECK (satisfaction BETWEEN 1 AND 5),
  notes               TEXT DEFAULT '',
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for fast queries & delta sync
CREATE INDEX idx_profiles_owner         ON profiles(owner_user_id);
CREATE INDEX idx_categories_profile     ON categories(profile_id, updated_at);
CREATE INDEX idx_vocab_profile_cat      ON vocabulary(profile_id, category_id);
CREATE INDEX idx_vocab_sync             ON vocabulary(profile_id, updated_at);
CREATE INDEX idx_history_profile_time   ON history(profile_id, created_at DESC);
CREATE INDEX idx_contacts_profile       ON emergency_contacts(profile_id);
CREATE INDEX idx_evals_profile_time     ON evaluations(profile_id, created_at DESC);
```

### 4.4 IndexedDB Migration Note (Legacy `speakeasy_` → `vocabridge_`)
When bumping `src/services/database.js` to `DB_VERSION = 2`:
1. Add two new object stores: `sync_queue` (pending offline mutations) and `media_blobs` (cached recorded audio clips & images).
2. Add `updatedAt`, `isDeleted`, `isPinned`, `audioBlobId`, and `profileId` fields to vocabulary/category records.
3. On first boot of v2, read any existing data from `speakeasy_aac_db` (and `speakeasy_*` keys in `localStorage`) and copy it non-destructively into `vocabridge_aac_db` so existing users lose **zero** phrases.

---

## 5. Login & Authentication Architecture

### 5.1 Golden Rule for AAC Auth: **Guest-First, Login-Optional**
> A speech-disabled user in an urgent situation must **never** be blocked by a login screen.

**Three-Mode Access Model:**
1. **Guest / Local Mode (Default on first open):**
   - Full AAC communication, emergency phrases, sentence builder, TTS, and local IndexedDB work immediately with zero signup.
2. **Signed-In Caregiver / User Mode:**
   - Unlocks cross-device cloud backup & sync, multiple learner profiles, photo/voice clip cloud backup, and clinician sharing.
   - Once signed in, the session stays cached securely offline — losing internet **never** logs the user out.
3. **Caregiver Lock (Optional Secondary Gate):**
   - Protects only `Caregiver Panel` edits (vocab deletion, settings reset, backup export).
   - Upgrade from plaintext `settings.caregiverPin` to a salted hash (`SHA-256` with random salt via Web Crypto API for offline check, plus server-side `bcrypt`/`Argon2` when signed in).
   - Add a **"Forgot PIN?"** recovery flow that verifies the signed-in caregiver's password/email.

### 5.2 Authentication Sequence Flow

```mermaid
sequenceDiagram
    actor User
    participant App as VocaBridge PWA
    participant IDB as IndexedDB (Local)
    participant API as Auth / Sync Server
    participant DB as SQLite / Postgres

    User->>App: Opens VocaBridge
    App->>IDB: Load local profile, vocab & settings
    IDB-->>App: Instant render (works offline!)

    alt User taps "Sign In / Sync"
        User->>App: Submits email + password (or Google OAuth)
        App->>API: POST /api/auth/login
        API->>DB: Verify password_hash (Argon2 / bcrypt)
        DB-->>API: User + default profile
        API-->>App: HttpOnly Secure Refresh Cookie + Short-Lived Access JWT (15m)
        App->>API: POST /api/sync (push local guest data + pull cloud delta)
        API->>DB: Upsert merged records (last-write-wins by updated_at)
        DB-->>API: Latest state + server sync cursor
        API-->>App: Synced payload
        App->>IDB: Persist merged data & lastSyncedAt
        App-->>User: Show "Synced just now" badge
    end

    Note over App,IDB: If device goes offline, user keeps communicating & edits queue in sync_queue
```

### 5.3 Auth Feature Checklist
- [x] **Continue as Guest** button prominent on the Auth screen (migrations prompt asks *"Merge your existing local phrases into your account?"* upon first sign-up).
- [ ] **Email + Password Sign Up & Login** with client & server validation (`zod`).
- [ ] **Google OAuth Sign-In** (optional 1-tap login for caregivers; native in Supabase, Passport/Arctic in Node).
- [ ] **Password Reset / Magic Link** via email (no dead-end lockouts).
- [ ] **Session Security:**
  - Short-lived Access Token (`15 min`) + Rotating Refresh Token (`30 days`) stored in **`HttpOnly`, `SameSite=Lax`, `Secure` cookies** (never store long-lived secrets in `localStorage`).
  - Rate limit `/api/auth/*` (e.g., max 5 login attempts per IP/email per minute).
  - Generic error message on failure (*"Invalid email or password"*) to prevent account enumeration.
- [ ] **Account Deletion & Data Export (Privacy Compliance):**
  - One-click *"Download My Data (JSON)"* and *"Delete My Account & Cloud Data"* inside Account Settings.
- [ ] **Role-Based Access Control (RBAC):**
  - `caregiver`: manage own profiles, vocab, emergency contacts, evaluations.
  - `clinician`: read/edit assigned patient profiles only (with explicit invite/consent).
  - `admin`: system health & starter pack curation (no access to private history).

### 5.4 Environment Variables Template (`.env.example`)
**If using Option A (Supabase):**
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```
**If using Option B (Custom Express + SQLite/Turso):**
```env
# Frontend (.env)
VITE_API_BASE_URL=http://localhost:4000/api

# Backend (server/.env — NEVER commit!)
PORT=4000
NODE_ENV=development
DATABASE_URL=file:./data/vocabridge.db
# For Turso cloud SQLite:
# DATABASE_URL=libsql://your-db.turso.io
# DATABASE_AUTH_TOKEN=your-turso-token
JWT_ACCESS_SECRET=replace-with-64-char-random-secret
JWT_REFRESH_SECRET=replace-with-different-64-char-random-secret
CLIENT_ORIGIN=http://localhost:5173
```

---

## 6. Offline-First Sync Strategy

Keep **IndexedDB as the Source of Truth for the UI** so taps always happen in `< 16ms`, whether online or on a rural bus with no signal.

### How Delta Sync Works
1. **Local Mutation:** When a user edits a phrase, uploads a photo, or increments `usageCount`:
   - Write immediately to IndexedDB with `updatedAt = new Date().toISOString()`.
   - Append a compact record to `sync_queue`: `{ entity, id, action: 'upsert' | 'delete', payload, queuedAt }`.
   - Never hard-delete synced rows — set `isDeleted = true` (tombstone) so deletions propagate to other devices.
2. **Background Push/Pull Triggers:**
   - On app open (if signed in & online)
   - When `window`'s `online` event fires
   - Debounced `3s` after local edits
   - Manual **"Sync Now"** button in the Profile/Sync popover
3. **Conflict Resolution:**
   - **Phrases / Categories / Settings:** Last-Write-Wins (LWW) using ISO UTC `updatedAt` timestamp (simple, predictable, great for small DBs).
   - **Usage Counts:** Merge by taking `MAX(local, remote)` or sending delta increments so taps on two devices both count.
   - **History / Evaluations:** Append-only (unique UUIDs), never overwrite.
4. **Media (Photos & Voice Clips):**
   - Keep compressed thumbnails (`≤ 40KB` JPEG) and voice clips (`≤ 80KB` Opus/WebM) in IndexedDB `media_blobs`.
   - Upload binaries separately via signed URL / `multipart/form-data` only when online; store only the returned `image_url` / `audio_url` in SQL.
5. **Sync Status Indicator (Visible but Calm):**
   - `Synced` (green dot) · `Syncing…` (blue pulse) · `Saved Locally (Offline)` (amber dot) · `Sync Error — Retry` (red dot, click to retry).

---

## 7. Recommended Tech Stack & Folder Structure

### Dependencies to Add
```bash
# UI / Offline / Validation (Frontend)
npm install zod vite-plugin-pwa

# Option A: Supabase BaaS (Recommended for speed)
npm install @supabase/supabase-js

# Option B: Custom Small SQL Backend (inside /server)
npm install express cors cookie-parser helmet express-rate-limit bcryptjs jsonwebtoken zod better-sqlite3
# Or swap better-sqlite3 for @libsql/client if deploying to Turso cloud SQLite
```

### Target Project Structure
```text
VocaBridge/
├── public/
│   ├── icon.svg
│   ├── manifest.json
│   └── fonts/                      # Optional cached Telugu/Devanagari woff2
├── server/                         # Only needed for Option B (SQLite/Turso backend)
│   ├── src/
│   │   ├── index.js                # Express app, Helmet, CORS, rate limit
│   │   ├── db.js                   # SQLite connection + migrations runner
│   │   ├── schema.sql              # Relational schema from Section 4.3
│   │   ├── middleware/
│   │   │   └── auth.js             # Cookie/JWT verify + requireRole
│   │   └── routes/
│   │       ├── auth.routes.js      # Register, login, refresh, logout, me
│   │       ├── profile.routes.js   # Profiles, settings, emergency contacts
│   │       ├── sync.routes.js      # Delta push/pull endpoint
│   │       └── media.routes.js     # Photo & voice clip upload/fetch
│   ├── data/vocabridge.db          # Single small SQLite file (gitignored!)
│   └── .env.example
├── src/
│   ├── components/
│   │   ├── auth/
│   │   │   ├── AuthModal.jsx       # Login / Sign Up / Guest / Merge prompt
│   │   │   ├── ProfileSwitcher.jsx # Multi-profile selector + sync badge
│   │   │   └── PinGate.jsx         # Hashed caregiver PIN modal + recovery
│   │   ├── common/
│   │   │   ├── Toast.jsx           # Accessible ARIA live toast notifications
│   │   │   ├── Modal.jsx           # Focus-trapped reusable modal/bottom-sheet
│   │   │   └── SyncBadge.jsx
│   │   ├── layout/
│   │   │   ├── Navbar.jsx          # Decluttered topbar + 5-tab mobile nav
│   │   │   └── SpeechBar.jsx       # Sticky bar + waveform + save-favorite
│   │   └── aac/
│   │       ├── CategoryCard.jsx
│   │       ├── CommunicationCard.jsx
│   │       ├── BodyPainMap.jsx     # Interactive pain location + severity
│   │       ├── EmergencySOS.jsx    # Floating SOS + Medical Info card
│   │       ├── AudioRecorder.jsx   # MediaRecorder voice clip widget
│   │       ├── FullscreenText.jsx
│   │       └── SymbolIcon.jsx
│   ├── pages/
│   │   ├── Onboarding.jsx          # 3-step first-run setup
│   │   ├── Dashboard.jsx
│   │   ├── Communication.jsx
│   │   ├── SentenceBuilder.jsx
│   │   ├── TextToSpeech.jsx        # Includes offline word prediction bar
│   │   ├── Routines.jsx            # Daily visual schedule / now-next
│   │   ├── Settings.jsx
│   │   └── caregiver/              # Split from old 952-line Caregiver.jsx
│   │       ├── CaregiverLayout.jsx
│   │       ├── VocabManager.jsx
│   │       ├── CategoryManager.jsx
│   │       ├── ProfileManager.jsx
│   │       ├── UsabilityLog.jsx
│   │       └── SyncBackupPanel.jsx
│   ├── services/
│   │   ├── database.js             # IndexedDB v2 (vocabridge_aac_db)
│   │   ├── sync.js                 # Queue + delta push/pull + LWW merge
│   │   ├── auth.js                 # Auth API / Supabase client wrapper
│   │   ├── audio.js                # Local recorded clip playback + cache
│   │   ├── speech.js               # TTS with clip -> TTS -> visual fallback
│   │   ├── predictor.js            # Offline n-gram / frequency word predictor
│   │   └── offline.js
│   ├── styles/                     # Split from old 3,200-line style.css
│   │   ├── tokens.css              # Themes, typography, spacing, WCAG AAA
│   │   ├── layout.css              # App shell, nav, bottom sheet, responsive
│   │   ├── components.css          # Cards, speech bar, modals, toasts
│   │   ├── pages.css               # Dashboard, builder, caregiver, auth
│   │   └── print.css               # Printable laminated AAC sheets
│   ├── data/
│   │   ├── translations.js
│   │   └── vocabulary.js
│   ├── App.jsx
│   └── main.jsx
├── .env.example
├── package.json
└── vite.config.js                  # Add VitePWA plugin config
```

---

## 8. API Endpoints Reference

Base URL: `/api` (for Option B; Option A uses Supabase client + RLS policies over the same tables).

### Authentication
| Method | Endpoint | Purpose | Auth Required |
|---|---|---|---|
| `POST` | `/auth/register` | Create account (`email`, `password`, `fullName`) + default profile | No |
| `POST` | `/auth/login` | Sign in; sets HttpOnly refresh cookie + returns access token & user | No |
| `POST` | `/auth/refresh` | Rotate refresh cookie and issue a fresh access token | Cookie |
| `POST` | `/auth/logout` | Revoke current session & clear cookie | Yes |
| `GET` | `/auth/me` | Return current user + managed profiles | Yes |
| `POST` | `/auth/forgot-password` | Send password reset link/token | No |
| `POST` | `/auth/reset-password` | Complete reset with verified token | No |
| `PUT` | `/auth/caregiver-pin` | Set, update, or remove hashed caregiver PIN | Yes |
| `DELETE` | `/auth/account` | Permanently delete user account & all cloud data | Yes |

### Profiles, Settings & Emergency Contacts
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/profiles` | List profiles owned by/shared with user |
| `POST` | `/profiles` | Create a new learner/patient profile |
| `PATCH` | `/profiles/:profileId` | Update name, language, blood group, allergies, medical notes |
| `DELETE` | `/profiles/:profileId` | Delete a profile (cannot leave zero profiles unless deleting account) |
| `GET` / `PUT` | `/profiles/:profileId/settings` | Fetch or update accessibility & voice settings |
| `GET` / `POST` / `DELETE` | `/profiles/:profileId/contacts` | Manage emergency contacts |

### Sync, Media & Reports
| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/sync` | **Main endpoint:** send `{ profileId, lastSyncedAt, changes }` → returns server deltas & new `serverTime` |
| `POST` | `/media/photo` | Upload compressed custom card photo (`multipart/form-data` or base64, max 500KB) |
| `POST` | `/media/audio` | Upload recorded phrase voice clip (max 1MB, `audio/webm` / `audio/mp4`) |
| `DELETE` | `/media/:key` | Remove unused photo or voice clip |
| `GET` | `/profiles/:profileId/evaluations/export` | Download CSV usability evaluation report |

**Sample `POST /api/sync` Payload:**
```json
{
  "profileId": "prof_01j8x...",
  "lastSyncedAt": "2026-12-22T12:00:00.000Z",
  "changes": {
    "categories": [],
    "vocabulary": [
      {
        "id": "custom_1734888123",
        "category_id": "food",
        "label_en": "Warm Soup",
        "phrase_en": "Please bring warm soup.",
        "is_pinned": true,
        "usage_count": 3,
        "is_deleted": false,
        "updated_at": "2026-12-22T16:40:12.000Z"
      }
    ],
    "settings": null,
    "history": [],
    "evaluations": []
  }
}
```

---

## 9. Security, Privacy & Accessibility Checklist

### Security & Privacy
- [ ] **Never store plaintext passwords or PINs** (use `Argon2id` or `bcryptjs` with cost `≥ 10` on backend; salted Web Crypto hash for offline Caregiver PIN).
- [ ] **Strict data isolation:** Every DB query filters by `owner_user_id = currentUser.id` (or Supabase Row Level Security policies).
- [ ] **HTTPS everywhere** + `Secure`, `HttpOnly`, `SameSite=Lax` cookies.
- [ ] **Input validation & sanitization** on all API routes with `zod` (reject oversized images/audio and invalid MIME types).
- [ ] **Privacy toggle honored in sync:** When `settings.saveHistory === false`, never queue or upload `history` rows to the cloud.
- [ ] **Zero message telemetry:** Never send spoken phrases to third-party analytics.
- [ ] **Add `.env`, `server/data/*.db`, and uploaded media folders to `.gitignore`.**

### Accessibility (WCAG 2.2 AA / AAA)
- [ ] Keyboard navigation (`Tab`, `Enter`, `Space`, `Esc` to close modals) across every new screen.
- [ ] Focus trap inside `AuthModal`, `EmergencySOS`, `BodyPainMap`, and mobile `Menu` bottom sheet.
- [ ] Live regions (`aria-live="polite"` on Speech Bar and Toasts; `aria-live="assertive"` on Emergency SOS).
- [ ] Contrast verified ≥ `4.5:1` on all default themes and ≥ `7:1` on High Contrast.
- [ ] Minimum `48×48px` hit target on all interactive controls (including close `×` and `+` add buttons).
- [ ] Respect `prefers-reduced-motion` and `prefers-color-scheme`.

---

## 10. Phased Implementation Roadmap

### Phase 1 — Codebase Cleanup & Quick UI/UX Wins (Week 1)
- [ ] Split `src/style.css` into `src/styles/{tokens,layout,components,pages,print}.css`.
- [ ] Split `src/pages/Caregiver.jsx` into 5 modular components under `src/pages/caregiver/`.
- [ ] Declutter `Navbar.jsx` (5-item mobile bottom nav + `Menu` bottom sheet).
- [ ] Add reusable `Modal.jsx` (focus trap) and `Toast.jsx` components.
- [ ] Add `vite-plugin-pwa` for reliable full-bundle offline caching on first visit.
- [ ] Upgrade `database.js` to v2 (`vocabridge_aac_db`) with automatic migration from `speakeasy_aac_db`.
- [ ] Upgrade Caregiver PIN to salted Web Crypto hash + add `isPinned` favorites & `system` theme.

### Phase 2 — High-Impact AAC Features (Week 2)
- [ ] Build `AudioRecorder.jsx` + `src/services/audio.js` for caregiver voice clips (fixes missing Telugu/Hindi voices!).
- [ ] Build `BodyPainMap.jsx` with severity selector and localized speech output.
- [ ] Build `EmergencySOS.jsx` (global access button + Medical Info card + `tel:`/`sms:`).
- [ ] Build 3-step `Onboarding.jsx` wizard (with Guest-first option).
- [ ] Add Bilingual dual-label card toggle & printable `@media print` board view.
- [ ] Add drag-and-drop / arrow-button card reordering in `VocabManager.jsx`.

### Phase 3 — Small Database & Login Authentication (Week 3)
- [ ] Choose backend: **Supabase (Option A)** *or* **Express + SQLite/Turso (Option B)**.
- [ ] Apply `schema.sql` and create auth tables (`users`, `sessions`, `profiles`) + RLS/ownership middleware.
- [ ] Build `AuthModal.jsx` (Sign In, Sign Up, Forgot Password, Continue as Guest).
- [ ] Implement *"Merge local guest data into account?"* flow on first sign-in.
- [ ] Implement `ProfileSwitcher.jsx` for multi-profile support.
- [ ] Add Account Settings: export JSON, change password/PIN, delete account.

### Phase 4 — Offline-First Cloud Sync & Media Upload (Week 4)
- [ ] Implement `sync_queue` in IndexedDB v2 + `src/services/sync.js` (delta push/pull, LWW, soft-delete tombstones).
- [ ] Wire `SyncBadge.jsx` (`Synced`, `Syncing`, `Offline`, `Error — Retry`).
- [ ] Sync custom card photos & recorded voice clips with local caching in `media_blobs`.
- [ ] Test conflict resolution across two browser tabs / two devices + airplane mode recovery.

### Phase 5 — Smart Features, Testing & Polish (Week 5)
- [ ] Add offline word prediction (`src/services/predictor.js`) + *"I'm typing..."* button in `TextToSpeech.jsx`.
- [ ] Add `Routines.jsx` daily visual schedule / Now-Next board.
- [ ] Add Dwell-to-Select accessibility mode & 2-switch scanning option.
- [ ] Test end-to-end: offline reload, Lighthouse PWA/Accessibility score ≥ 95, screen reader pass (NVDA/TalkBack), Telugu & Hindi glyph rendering, mobile 360px layout, and real auth/logout/sync flows.

---

### Recommended First Next Step
Start with **Phase 1 + Option A (Supabase) OR Option B (Express + SQLite)** depending on your goal:
- **Building a real product / deploying online quickly?** → Go with **Supabase** (Auth + Postgres + Storage free tier, zero server hosting).
- **Building a college / hackathon project where evaluators inspect a local DB file?** → Go with **Express + `better-sqlite3`** (single `vocabridge.db` file, runs anywhere with `npm run dev`).

> *Document generated from a direct audit of the VocaBridge codebase (`package.json`, `src/App.jsx`, `src/services/database.js`, `src/services/speech.js`, `src/pages/*`, `src/components/*`, `src/data/*`, `public/*`).*
