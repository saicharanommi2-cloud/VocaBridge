-- VocaBridge AAC — Small Relational SQLite Schema (node:sqlite)
-- Works out of the box with zero external services or C++ build tools.

CREATE TABLE IF NOT EXISTS users (
  id                  TEXT PRIMARY KEY,
  email               TEXT NOT NULL UNIQUE,
  password_hash       TEXT NOT NULL,
  role                TEXT NOT NULL DEFAULT 'caregiver'
                      CHECK (role IN ('caregiver', 'clinician', 'admin')),
  full_name           TEXT NOT NULL DEFAULT '',
  caregiver_pin_hash  TEXT,
  reset_token_hash    TEXT,
  reset_expires_at    TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash  TEXT NOT NULL UNIQUE,
  device_label        TEXT DEFAULT 'Web Browser',
  expires_at          TEXT NOT NULL,
  created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  id                  TEXT PRIMARY KEY,
  owner_user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name        TEXT NOT NULL,
  preferred_language  TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te', 'hi')),
  blood_group         TEXT DEFAULT '',
  allergies           TEXT DEFAULT '',
  medical_notes       TEXT DEFAULT '',
  is_default          INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_settings (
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
  dwell_ms            INTEGER NOT NULL DEFAULT 0,
  sync_version        INTEGER NOT NULL DEFAULT 1,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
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
  is_deleted          INTEGER NOT NULL DEFAULT 0,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vocabulary (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_id         TEXT NOT NULL,
  label_en            TEXT NOT NULL,
  label_te            TEXT NOT NULL DEFAULT '',
  label_hi            TEXT NOT NULL DEFAULT '',
  phrase_en           TEXT NOT NULL,
  phrase_te           TEXT NOT NULL DEFAULT '',
  phrase_hi           TEXT NOT NULL DEFAULT '',
  icon                TEXT NOT NULL DEFAULT 'message',
  image_url           TEXT DEFAULT '',
  audio_data          TEXT DEFAULT '',
  is_emergency        INTEGER NOT NULL DEFAULT 0,
  is_pinned           INTEGER NOT NULL DEFAULT 0,
  usage_count         INTEGER NOT NULL DEFAULT 0,
  sort_order          INTEGER NOT NULL DEFAULT 99,
  is_deleted          INTEGER NOT NULL DEFAULT 0,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS emergency_contacts (
  id                      TEXT PRIMARY KEY,
  profile_id              TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name                    TEXT NOT NULL,
  relationship            TEXT NOT NULL DEFAULT '',
  phone                   TEXT NOT NULL,
  email                   TEXT DEFAULT '',
  email_verified          INTEGER NOT NULL DEFAULT 0,
  email_verify_token_hash TEXT,
  email_verify_expires_at TEXT,
  is_primary              INTEGER NOT NULL DEFAULT 0,
  sort_order              INTEGER NOT NULL DEFAULT 1,
  is_deleted              INTEGER NOT NULL DEFAULT 0,
  updated_at              TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routines (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  time_slot           TEXT NOT NULL DEFAULT '08:00',
  icon                TEXT NOT NULL DEFAULT 'clock',
  completed           INTEGER NOT NULL DEFAULT 0,
  sort_order          INTEGER NOT NULL DEFAULT 1,
  is_deleted          INTEGER NOT NULL DEFAULT 0,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS history (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  spoken_text         TEXT NOT NULL,
  language            TEXT NOT NULL DEFAULT 'en',
  icon                TEXT DEFAULT 'message',
  is_emergency        INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluations (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  participant         TEXT NOT NULL,
  role                TEXT NOT NULL DEFAULT 'User',
  task                TEXT NOT NULL,
  completed           INTEGER NOT NULL DEFAULT 1,
  duration_sec        REAL NOT NULL DEFAULT 0,
  taps                INTEGER NOT NULL DEFAULT 1,
  satisfaction        INTEGER NOT NULL DEFAULT 3 CHECK (satisfaction BETWEEN 1 AND 5),
  notes               TEXT DEFAULT '',
  created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS emergency_alerts (
  id                  TEXT PRIMARY KEY,
  profile_id          TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  caller_name         TEXT NOT NULL,
  caller_phone        TEXT DEFAULT '',
  caller_email        TEXT DEFAULT '',
  caller_address      TEXT DEFAULT '',
  caretaker_name      TEXT DEFAULT '',
  caretaker_phone     TEXT DEFAULT '',
  caretaker_email     TEXT DEFAULT '',
  message             TEXT NOT NULL,
  location_lat        REAL,
  location_lng        REAL,
  sms_status          TEXT NOT NULL DEFAULT 'device_ready',
  email_status        TEXT NOT NULL DEFAULT 'not_configured',
  acknowledged        INTEGER NOT NULL DEFAULT 0,
  acknowledged_at     TEXT,
  created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qr_profiles (
  id                     TEXT PRIMARY KEY,
  profile_id             TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  owner_user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token                  TEXT NOT NULL UNIQUE,
  is_active              INTEGER NOT NULL DEFAULT 1,
  expires_at             TEXT,
  display_name           TEXT NOT NULL DEFAULT '',
  avatar_url             TEXT DEFAULT '',
  preferred_method       TEXT DEFAULT 'Picture cards & Text-to-Speech',
  difficulties           TEXT DEFAULT '',
  specific_needs         TEXT DEFAULT '',
  preferred_language     TEXT NOT NULL DEFAULT 'en',
  emergency_instructions TEXT DEFAULT '',
  comm_guide_json        TEXT NOT NULL DEFAULT '{}',
  privacy_json           TEXT NOT NULL DEFAULT '{}',
  quick_buttons_json     TEXT NOT NULL DEFAULT '[]',
  scan_count             INTEGER NOT NULL DEFAULT 0,
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qr_requests (
  id                     TEXT PRIMARY KEY,
  qr_profile_id          TEXT NOT NULL REFERENCES qr_profiles(id) ON DELETE CASCADE,
  visitor_name           TEXT NOT NULL DEFAULT 'Visitor',
  visitor_note           TEXT DEFAULT '',
  status                 TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  session_token          TEXT NOT NULL UNIQUE,
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qr_messages (
  id                     TEXT PRIMARY KEY,
  qr_profile_id          TEXT NOT NULL REFERENCES qr_profiles(id) ON DELETE CASCADE,
  request_id             TEXT NOT NULL REFERENCES qr_requests(id) ON DELETE CASCADE,
  sender_role            TEXT NOT NULL CHECK (sender_role IN ('visitor', 'user', 'caretaker')),
  sender_name            TEXT NOT NULL DEFAULT '',
  text                   TEXT NOT NULL,
  language               TEXT NOT NULL DEFAULT 'en',
  created_at             TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qr_activity (
  id                     TEXT PRIMARY KEY,
  qr_profile_id          TEXT NOT NULL REFERENCES qr_profiles(id) ON DELETE CASCADE,
  event_type             TEXT NOT NULL,
  summary                TEXT NOT NULL,
  created_at             TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_owner       ON profiles(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user        ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_categories_sync      ON categories(profile_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_vocab_sync           ON vocabulary(profile_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_vocab_category       ON vocabulary(profile_id, category_id);
CREATE INDEX IF NOT EXISTS idx_contacts_profile     ON emergency_contacts(profile_id);
CREATE INDEX IF NOT EXISTS idx_routines_profile     ON routines(profile_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_history_profile_time ON history(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_evals_profile_time   ON evaluations(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_profile_time  ON emergency_alerts(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_qr_token             ON qr_profiles(token);
CREATE INDEX IF NOT EXISTS idx_qr_req_profile       ON qr_requests(qr_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_qr_msg_req           ON qr_messages(request_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_qr_act_profile       ON qr_activity(qr_profile_id, created_at DESC);
