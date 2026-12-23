import React, { useState } from 'react';
import { Volume2, Activity } from 'lucide-react';
import { Modal } from '../common/Modal';

const BODY_PARTS = [
  { id: 'head', x: 100, y: 38, r: 22, label: { en: 'Head', te: 'తల', hi: 'सिर' } },
  { id: 'throat', x: 100, y: 74, r: 12, label: { en: 'Throat', te: 'గొంతు', hi: 'गला' } },
  { id: 'chest', x: 100, y: 112, r: 22, label: { en: 'Chest', te: 'ఛాతీ', hi: 'छाती' } },
  { id: 'stomach', x: 100, y: 158, r: 22, label: { en: 'Stomach', te: 'కడుపు', hi: 'पेट' } },
  { id: 'left_arm', x: 52, y: 132, r: 16, label: { en: 'Left Arm', te: 'ఎడమ చేయి', hi: 'बायाँ हाथ' } },
  { id: 'right_arm', x: 148, y: 132, r: 16, label: { en: 'Right Arm', te: 'కుడి చేయి', hi: 'दायाँ हाथ' } },
  { id: 'back', x: 100, y: 198, r: 16, label: { en: 'Lower Back', te: 'నడుము', hi: 'कमर' } },
  { id: 'left_leg', x: 80, y: 248, r: 18, label: { en: 'Left Leg', te: 'ఎడమ కాలు', hi: 'बायाँ पैर' } },
  { id: 'right_leg', x: 120, y: 248, r: 18, label: { en: 'Right Leg', te: 'కుడి కాలు', hi: 'दायाँ पैर' } },
];

const SEVERITIES = [
  { id: 'mild', color: '#16A34A', bg: '#DCFCE7', label: { en: 'Mild', te: 'తక్కువ', hi: 'हल्का' } },
  { id: 'moderate', color: '#D97706', bg: '#FEF3C7', label: { en: 'Moderate', te: 'మధ్యస్థం', hi: 'मध्यम' } },
  { id: 'severe', color: '#DC2626', bg: '#FEE2E2', label: { en: 'Severe', te: 'తీవ్రమైన', hi: 'तेज़' } },
];

function buildPainSentence(part, severity, lang) {
  const p = part.label[lang] || part.label.en;
  const s = severity.label[lang] || severity.label.en;
  if (lang === 'te') return `నాకు ${p}లో ${s} నొప్పి ఉంది.`;
  if (lang === 'hi') return `मेरे ${p} में ${s} दर्द हो रहा है।`;
  return `I have ${s.toLowerCase()} pain in my ${p.toLowerCase()}.`;
}

export function BodyPainMap({ open, language = 'en', onClose, onSpeakPain }) {
  const [selectedPart, setSelectedPart] = useState(BODY_PARTS[0]);
  const [severity, setSeverity] = useState(SEVERITIES[1]);

  const sentence = buildPainSentence(selectedPart, severity, language);

  return (
    <Modal open={open} onClose={onClose} title="Body Pain Map" size="lg">
      <div className="pain-map-layout">
        <div className="pain-figure-box">
          <svg viewBox="0 0 200 295" className="pain-svg" role="img" aria-label="Interactive human body diagram">
            {/* Simple friendly silhouette */}
            <circle cx="100" cy="38" r="24" fill="#E2E8F0" stroke="#64748B" strokeWidth="2.5" />
            <rect x="88" y="62" width="24" height="18" rx="6" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />
            <rect x="66" y="80" width="68" height="118" rx="22" fill="#E2E8F0" stroke="#64748B" strokeWidth="2.5" />
            <rect x="38" y="86" width="26" height="96" rx="13" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />
            <rect x="136" y="86" width="26" height="96" rx="13" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />
            <rect x="68" y="198" width="28" height="86" rx="14" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />
            <rect x="104" y="198" width="28" height="86" rx="14" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />

            {BODY_PARTS.map((part) => {
              const active = selectedPart.id === part.id;
              return (
                <g
                  key={part.id}
                  onClick={() => setSelectedPart(part)}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  aria-label={part.label[language] || part.label.en}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelectedPart(part)}
                >
                  <circle
                    cx={part.x}
                    cy={part.y}
                    r={part.r * 0.65}
                    fill={active ? severity.color : 'rgba(15, 118, 110, 0.25)'}
                    stroke={active ? '#FFFFFF' : '#0F766E'}
                    strokeWidth={active ? 3 : 2}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="pain-controls">
          <div>
            <p className="setting-label" style={{ marginBottom: 8 }}>
              <Activity size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              1. Where does it hurt?
            </p>
            <div className="pain-chip-grid">
              {BODY_PARTS.map((part) => (
                <button
                  key={part.id}
                  type="button"
                  className={`seg-btn ${selectedPart.id === part.id ? 'active' : ''}`}
                  onClick={() => setSelectedPart(part)}
                >
                  {part.label[language] || part.label.en}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="setting-label" style={{ marginBottom: 8 }}>2. How strong is the pain?</p>
            <div className="pain-severity-row">
              {SEVERITIES.map((sev) => (
                <button
                  key={sev.id}
                  type="button"
                  className={`severity-btn ${severity.id === sev.id ? 'active' : ''}`}
                  style={{ '--sev-color': sev.color, '--sev-bg': sev.bg }}
                  onClick={() => setSeverity(sev)}
                >
                  {sev.label[language] || sev.label.en}
                </button>
              ))}
            </div>
          </div>

          <div className="pain-preview-card">
            <span className="pain-preview-label">Ready to speak:</span>
            <p className="pain-preview-text">{sentence}</p>
          </div>

          <button
            type="button"
            className="sb-btn sb-btn-danger btn-lg"
            style={{ width: '100%' }}
            onClick={() => {
              onSpeakPain(sentence);
              onClose();
            }}
          >
            <Volume2 size={22} />
            <span>Speak Pain Alert</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
