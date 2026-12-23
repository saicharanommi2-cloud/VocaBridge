import React from 'react';
import {
  Volume2,
  Eye,
  ScanLine,
  Shield,
  Trash2,
  Globe,
  CheckCircle2,
  AlertCircle,
  Printer,
  HeartPulse,
} from 'lucide-react';
import { LANGUAGES, getText } from '../data/translations';
import { isSpeechSupported } from '../services/speech';

const THEMES = [
  { id: 'calm', name: 'Calm Light', previewBg: '#F5F8FA', previewAccent: '#0D9488' },
  { id: 'sand', name: 'Soft Sand', previewBg: '#FAF5EE', previewAccent: '#B45309' },
  { id: 'slate', name: 'Deep Slate', previewBg: '#0F172A', previewAccent: '#2DD4BF' },
  { id: 'contrast', name: 'High Contrast', previewBg: '#000000', previewAccent: '#FACC15' },
  { id: 'system', name: 'Auto System', previewBg: 'linear-gradient(135deg, #F5F8FA 50%, #0F172A 50%)', previewAccent: '#0D9488' },
];

const TEXT_SIZES = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra Large' },
];

const BUTTON_SIZES = [
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra Large' },
];

export function Settings({
  settings,
  voices,
  onUpdateSettings,
  onTestVoice,
  onClearHistory,
  historyCount,
}) {
  const [medSaved, setMedSaved] = React.useState(false);

  const handleSaveMedical = async () => {
    await onUpdateSettings({
      medicalBloodGroup: settings.medicalBloodGroup || '',
      medicalAllergies: settings.medicalAllergies || '',
      medicalNotes: settings.medicalNotes || '',
    });
    setMedSaved(true);
    setTimeout(() => setMedSaved(false), 2500);
  };
  const supported = isSpeechSupported();
  const matchingVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith((settings.language || 'en').toLowerCase())
  );

  const testSample =
    settings.language === 'te'
      ? 'నమస్కారం, నాకు నీళ్లు కావాలి.'
      : settings.language === 'hi'
      ? 'नमस्ते, मुझे पानी चाहिए।'
      : 'Hello, I need water please.';

  return (
    <div className="page-stack">
      <div className="hero-compact">
        <div>
          <h1 className="page-title">{getText(settings.language, 'navSettings')}</h1>
          <p className="page-subtitle">
            Personalize display, buttons, speech speed, language, and interaction methods.
          </p>
        </div>
      </div>

      <div className="settings-grid">
        {/* Visual Accessibility */}
        <section className="panel-card">
          <div className="panel-header">
            <div className="section-title-row">
              <Eye size={20} />
              <h2 className="section-title">Display & Accessibility</h2>
            </div>
          </div>

          <div className="setting-group">
            <label className="setting-label">Text Size</label>
            <div className="segmented-row">
              {TEXT_SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`seg-btn ${settings.textSize === s.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ textSize: s.id })}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-group">
            <label className="setting-label">Button Size</label>
            <div className="segmented-row">
              {BUTTON_SIZES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`seg-btn ${settings.buttonSize === b.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ buttonSize: b.id })}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-group">
            <label className="setting-label">Color Theme & Contrast</label>
            <div className="theme-grid">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-card ${settings.theme === t.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: t.id })}
                >
                  <span
                    className="theme-swatch"
                    style={{
                      background: t.previewBg,
                      borderColor: t.previewAccent,
                    }}
                  >
                    <span className="swatch-dot" style={{ background: t.previewAccent }} />
                  </span>
                  <span className="theme-name">{t.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="setting-group">
            <label className="setting-label" htmlFor="user-name-input">
              Display Name (Optional)
            </label>
            <input
              id="user-name-input"
              type="text"
              className="text-input"
              value={settings.userName || ''}
              onChange={(e) => onUpdateSettings({ userName: e.target.value })}
              placeholder="e.g. Kiran"
            />
          </div>

          <button type="button" className="btn-outline" onClick={() => window.print()}>
            <Printer size={16} />
            <span>Print Laminated Backup Board</span>
          </button>
        </section>

        {/* Speech & Language */}
        <section className="panel-card">
          <div className="panel-header">
            <div className="section-title-row">
              <Volume2 size={20} />
              <h2 className="section-title">Voice & Speech Output</h2>
            </div>
          </div>

          <div className="setting-group">
            <label className="setting-label">
              <Globe size={15} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
              Preferred Language
            </label>
            <div className="segmented-row">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`seg-btn ${settings.language === l.code ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ language: l.code, voiceURI: '' })}
                >
                  {l.native}
                </button>
              ))}
            </div>
          </div>

          <div className={`voice-status-box ${supported && matchingVoices.length ? 'ok' : 'warn'}`}>
            {supported && matchingVoices.length ? (
              <>
                <CheckCircle2 size={18} />
                <span>
                  {matchingVoices.length} voice{matchingVoices.length > 1 ? 's' : ''} available on this
                  device for {LANGUAGES.find((l) => l.code === settings.language)?.label}.
                </span>
              </>
            ) : (
              <>
                <AlertCircle size={18} />
                <span>
                  {!supported
                    ? 'Text-to-speech is not supported in this browser. Text will still display clearly.'
                    : `No local ${LANGUAGES.find((l) => l.code === settings.language)?.label} voice detected on this device. Install a device voice pack for spoken output; text remains visible.`}
                </span>
              </>
            )}
          </div>

          {voices.length > 0 && (
            <div className="setting-group">
              <label className="setting-label" htmlFor="voice-select">
                Voice Selection
              </label>
              <select
                id="voice-select"
                className="text-input"
                value={settings.voiceURI || ''}
                onChange={(e) => onUpdateSettings({ voiceURI: e.target.value })}
              >
                <option value="">Automatic (best match for language)</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="setting-group">
            <div className="slider-head">
              <label className="setting-label" htmlFor="speech-rate">
                Speaking Speed
              </label>
              <span className="slider-val">{Number(settings.speechRate).toFixed(2)}×</span>
            </div>
            <input
              id="speech-rate"
              type="range"
              min="0.5"
              max="1.8"
              step="0.05"
              value={settings.speechRate}
              onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
              className="range-input"
            />
            <div className="preset-row">
              <button
                type="button"
                className="chip-btn"
                onClick={() => onUpdateSettings({ speechRate: 0.7 })}
              >
                Slow (0.7×)
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => onUpdateSettings({ speechRate: 0.95 })}
              >
                Normal (0.95×)
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => onUpdateSettings({ speechRate: 1.3 })}
              >
                Fast (1.3×)
              </button>
            </div>
          </div>

          <div className="setting-group">
            <div className="slider-head">
              <label className="setting-label" htmlFor="speech-pitch">
                Voice Pitch
              </label>
              <span className="slider-val">{Number(settings.speechPitch).toFixed(2)}</span>
            </div>
            <input
              id="speech-pitch"
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={settings.speechPitch}
              onChange={(e) => onUpdateSettings({ speechPitch: Number(e.target.value) })}
              className="range-input"
            />
          </div>

          <button
            type="button"
            className="sb-btn sb-btn-primary"
            onClick={() => onTestVoice(testSample)}
          >
            <Volume2 size={18} />
            <span>Test Voice</span>
          </button>
        </section>

        {/* Interaction & Switch Scanning */}
        <section className="panel-card">
          <div className="panel-header">
            <div className="section-title-row">
              <ScanLine size={20} />
              <h2 className="section-title">Interaction & Scanning</h2>
            </div>
          </div>

          <label className="toggle-row">
            <div>
              <strong>Auto-Speak on Tap</strong>
              <p>Immediately play speech when a picture card is tapped.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoSpeak}
              onChange={(e) => onUpdateSettings({ autoSpeak: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Emergency Attention Chime</strong>
              <p>Play a short two-tone sound before emergency phrases.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.emergencyTone}
              onChange={(e) => onUpdateSettings({ emergencyTone: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Gentle Vibration Feedback</strong>
              <p>Light haptic tap on supported mobile devices.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.hapticsEnabled}
              onChange={(e) => onUpdateSettings({ hapticsEnabled: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Switch / Auto-Scanning Mode</strong>
              <p>Highlights buttons one by one. Press Space, Enter, or tap the scan bar to select.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.scanMode}
              onChange={(e) => onUpdateSettings({ scanMode: e.target.checked })}
            />
          </label>

          {settings.scanMode && (
            <div className="setting-group">
              <div className="slider-head">
                <label className="setting-label" htmlFor="scan-speed">
                  Scan Highlight Interval
                </label>
                <span className="slider-val">{(settings.scanIntervalMs / 1000).toFixed(1)}s</span>
              </div>
              <input
                id="scan-speed"
                type="range"
                min="1000"
                max="4000"
                step="200"
                value={settings.scanIntervalMs}
                onChange={(e) => onUpdateSettings({ scanIntervalMs: Number(e.target.value) })}
                className="range-input"
              />
            </div>
          )}

          <div className="setting-group" style={{ marginTop: 12 }}>
            <div className="slider-head">
              <label className="setting-label" htmlFor="dwell-speed">
                Dwell-to-Select (Hover/Gaze)
              </label>
              <span className="slider-val">
                {settings.dwellMs ? `${(settings.dwellMs / 1000).toFixed(1)}s` : 'Off'}
              </span>
            </div>
            <input
              id="dwell-speed"
              type="range"
              min="0"
              max="2500"
              step="250"
              value={settings.dwellMs || 0}
              onChange={(e) => onUpdateSettings({ dwellMs: Number(e.target.value) })}
              className="range-input"
            />
          </div>
        </section>

        {/* Medical Info Card for SOS */}
        <section className="panel-card">
          <div className="panel-header">
            <div className="section-title-row">
              <HeartPulse size={20} />
              <h2 className="section-title">SOS Medical Info Card</h2>
            </div>
          </div>
          <p className="muted-note" style={{ marginTop: 0 }}>
            Shown inside the fullscreen Emergency SOS card for doctors &amp; helpers.
          </p>
          <div className="form-grid">
            <div className="setting-group">
              <label className="setting-label" htmlFor="med-blood">Blood Group</label>
              <input
                id="med-blood"
                className="text-input"
                value={settings.medicalBloodGroup || ''}
                onChange={(e) => onUpdateSettings({ medicalBloodGroup: e.target.value })}
                placeholder="e.g. B+"
              />
            </div>
            <div className="setting-group">
              <label className="setting-label" htmlFor="med-allergies">Allergies</label>
              <input
                id="med-allergies"
                className="text-input"
                value={settings.medicalAllergies || ''}
                onChange={(e) => onUpdateSettings({ medicalAllergies: e.target.value })}
                placeholder="e.g. Penicillin"
              />
            </div>
          </div>
          <div className="setting-group">
            <label className="setting-label" htmlFor="med-notes">Important Medical Notes</label>
            <input
              id="med-notes"
              className="text-input"
              value={settings.medicalNotes || ''}
              onChange={(e) => onUpdateSettings({ medicalNotes: e.target.value })}
              placeholder="e.g. Asthma inhaler in front pocket"
            />
          </div>
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="btn-primary" onClick={handleSaveMedical}>
              Save Medical Info
            </button>
            {medSaved && (
              <span className="muted-note" style={{ color: 'var(--teal-700, #0f766e)', fontWeight: 600 }}>
                Saved to device &amp; SOS card
              </span>
            )}
          </div>
        </section>

        {/* Privacy & Local Data */}
        <section className="panel-card">
          <div className="panel-header">
            <div className="section-title-row">
              <Shield size={20} />
              <h2 className="section-title">Privacy & Local Data</h2>
            </div>
          </div>

          <p className="muted-note">
            All vocabulary, uploaded photos, settings, and communication history are stored locally on
            this device inside IndexedDB. VocaBridge does not send your messages to external servers.
          </p>

          <label className="toggle-row">
            <div>
              <strong>Save Communication History</strong>
              <p>Keep a local list of recently spoken messages for quick replay.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.saveHistory}
              onChange={(e) => onUpdateSettings({ saveHistory: e.target.checked })}
            />
          </label>

          <div className="privacy-actions">
            <button
              type="button"
              className="btn-outline-danger"
              onClick={onClearHistory}
              disabled={!historyCount}
            >
              <Trash2 size={16} />
              <span>Clear History ({historyCount})</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
