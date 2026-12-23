import React, { useState } from 'react';
import { Globe, Eye, UserCheck, ArrowRight, ArrowLeft } from 'lucide-react';
import { LANGUAGES } from '../data/translations';

const THEMES = [
  { id: 'calm', name: 'Calm Light', bg: '#F4F7FA', accent: '#0F766E' },
  { id: 'sand', name: 'Soft Sand', bg: '#FAF5EE', accent: '#B45309' },
  { id: 'slate', name: 'Deep Slate', bg: '#0B1220', accent: '#14B8A6' },
  { id: 'contrast', name: 'High Contrast', bg: '#000000', accent: '#FACC15' },
];

export function Onboarding({ settings, onUpdateSettings, onCompleteGuest, onOpenAuth }) {
  const [step, setStep] = useState(1);

  return (
    <div className="onboarding-backdrop">
      <div className="onboarding-card">
        <div className="onboarding-brand">
          <img src="/icon.svg" alt="VocaBridge" className="loading-logo" />
          <h1>Welcome to VocaBridge</h1>
          <p>Quick 3-step setup — takes less than 30 seconds.</p>
        </div>

        <div className="onboarding-dots" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={`ob-dot ${step >= n ? 'active' : ''}`} />
          ))}
        </div>

        {step === 1 && (
          <div className="ob-step">
            <h2><Globe size={20} /> Choose Your Language &amp; Name</h2>
            <div className="segmented-row">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`seg-btn ${settings.language === l.code ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ language: l.code })}
                >
                  {l.native}
                </button>
              ))}
            </div>
            <div className="setting-group" style={{ marginTop: 14 }}>
              <label className="setting-label" htmlFor="ob-name">Your Name (Optional)</label>
              <input
                id="ob-name"
                className="text-input"
                value={settings.userName || ''}
                onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                placeholder="e.g. Kiran"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="ob-step">
            <h2><Eye size={20} /> Comfort Theme &amp; Button Size</h2>
            <div className="theme-grid">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-card ${settings.theme === t.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: t.id })}
                >
                  <span className="theme-swatch" style={{ background: t.bg, borderColor: t.accent }}>
                    <span className="swatch-dot" style={{ background: t.accent }} />
                  </span>
                  <span className="theme-name">{t.name}</span>
                </button>
              ))}
            </div>
            <div className="segmented-row" style={{ marginTop: 14 }}>
              {['normal', 'large', 'xlarge'].map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`seg-btn ${settings.buttonSize === b ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ buttonSize: b })}
                >
                  {b === 'xlarge' ? 'Extra Large' : b.charAt(0).toUpperCase() + b.slice(1)}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="ob-step">
            <h2><UserCheck size={20} /> Choose How to Start</h2>
            <p className="muted-note" style={{ marginTop: 0 }}>
              You can start speaking right away with no account, or sign in later to sync across devices with our SQLite database.
            </p>
            <div className="ob-choice-stack">
              <button type="button" className="sb-btn sb-btn-primary btn-lg" onClick={onCompleteGuest}>
                Start Communicating Now (Guest Mode)
              </button>
              <button type="button" className="btn-outline" style={{ padding: '14px 18px', justifyContent: 'center' }} onClick={onOpenAuth}>
                Sign In / Create Account for Cloud Sync
              </button>
            </div>
          </div>
        )}

        <div className="ob-footer">
          {step > 1 ? (
            <button type="button" className="btn-outline" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft size={16} /> Back
            </button>
          ) : (
            <button type="button" className="auth-link-btn" onClick={onCompleteGuest}>
              Skip Setup
            </button>
          )}
          {step < 3 && (
            <button type="button" className="sb-btn sb-btn-primary" onClick={() => setStep((s) => s + 1)}>
              Next <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
