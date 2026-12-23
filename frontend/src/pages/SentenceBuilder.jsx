import React, { useState } from 'react';
import { Volume2, Undo2, Trash2, BookmarkPlus, X, Check } from 'lucide-react';
import { SymbolIcon } from '../components/SymbolIcon';
import { SENTENCE_GROUPS } from '../data/vocabulary';
import { buildSentenceText, getLocalizedField, getText } from '../data/translations';

export function SentenceBuilder({ settings, onSpeakText, onSaveCustomPhrase }) {
  const [tokens, setTokens] = useState([]);
  const [savedNotice, setSavedNotice] = useState(false);
  const { language, buttonSize } = settings;

  const builtSentence = buildSentenceText(tokens, language);

  const handleAddToken = (word, group) => {
    setTokens((prev) => [
      ...prev,
      { ...word, uid: `${word.id}_${Date.now()}_${prev.length}`, color: group.color, bg: group.bg, border: group.border },
    ]);
    setSavedNotice(false);
  };

  const handleRemoveAt = (uid) => {
    setTokens((prev) => prev.filter((t) => t.uid !== uid));
  };

  const handleUndo = () => {
    setTokens((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setTokens([]);
    setSavedNotice(false);
  };

  const handleSpeak = () => {
    if (!builtSentence) return;
    onSpeakText(builtSentence, { icon: tokens[tokens.length - 1]?.icon || 'message' });
  };

  const handleSave = () => {
    if (!builtSentence || !tokens.length) return;
    const shortLabel = tokens.slice(0, 2).map((t) => getLocalizedField(t, 'label', language)).join(' ');
    onSaveCustomPhrase({
      label: {
        en: tokens.slice(0, 2).map((t) => t.label.en).join(' '),
        te: tokens.slice(0, 2).map((t) => t.label.te).join(' '),
        hi: tokens.slice(0, 2).map((t) => t.label.hi).join(' '),
      },
      phrase: {
        en: buildSentenceText(tokens, 'en'),
        te: buildSentenceText(tokens, 'te'),
        hi: buildSentenceText(tokens, 'hi'),
      },
      icon: tokens[tokens.length - 1]?.icon || 'message',
      category: 'daily',
      noteLabel: shortLabel,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2600);
  };

  const iconSize = buttonSize === 'xlarge' ? 46 : 36;

  return (
    <div className="page-stack">
      <div className="hero-compact">
        <div>
          <h1 className="page-title">{getText(language, 'builderTitle')}</h1>
          <p className="page-subtitle">{getText(language, 'builderSub')}</p>
        </div>
      </div>

      {/* Live Sentence Strip */}
      <section className="builder-strip" aria-label="Sentence being constructed">
        <div className="builder-tokens-area">
          {tokens.length ? (
            <>
              <div className="builder-token-chips">
                {tokens.map((t) => (
                  <button
                    key={t.uid}
                    type="button"
                    className="builder-chip"
                    onClick={() => handleRemoveAt(t.uid)}
                    style={{ '--chip-color': t.color, '--chip-bg': t.bg, '--chip-border': t.border }}
                    title="Tap to remove"
                  >
                    <SymbolIcon icon={t.icon} size={24} color={t.color} />
                    <span>{getLocalizedField(t, 'label', language)}</span>
                    <X size={14} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <div className="builder-preview-line">
                <span className="builder-output-text">{builtSentence}</span>
              </div>
            </>
          ) : (
            <p className="speech-placeholder">{getText(language, 'builderEmpty')}</p>
          )}
        </div>

        <div className="builder-actions">
          <button
            type="button"
            className="sb-btn sb-btn-primary"
            onClick={handleSpeak}
            disabled={!tokens.length}
          >
            <Volume2 size={20} />
            <span>{getText(language, 'speak')}</span>
          </button>
          <button
            type="button"
            className="sb-btn sb-btn-secondary"
            onClick={handleSave}
            disabled={!tokens.length}
          >
            {savedNotice ? <Check size={18} /> : <BookmarkPlus size={18} />}
            <span>{savedNotice ? 'Saved!' : getText(language, 'savePhrase')}</span>
          </button>
          <button
            type="button"
            className="sb-btn sb-btn-ghost"
            onClick={handleUndo}
            disabled={!tokens.length}
            aria-label={getText(language, 'removeLast')}
          >
            <Undo2 size={19} />
            <span>{getText(language, 'removeLast')}</span>
          </button>
          <button
            type="button"
            className="sb-btn sb-btn-ghost"
            onClick={handleClear}
            disabled={!tokens.length}
            aria-label={getText(language, 'clear')}
          >
            <Trash2 size={19} />
          </button>
        </div>
      </section>

      {/* Fitzgerald-key Word Groups */}
      <div className="builder-groups">
        {SENTENCE_GROUPS.map((group) => (
          <section
            key={group.id}
            className="builder-group-card"
            style={{ '--grp-color': group.color, '--grp-bg': group.bg, '--grp-border': group.border }}
          >
            <h2 className="builder-group-title">{getLocalizedField(group, 'title', language)}</h2>
            <div className="builder-word-grid">
              {group.words.map((word) => {
                const label = getLocalizedField(word, 'label', language);
                return (
                  <button
                    key={word.id}
                    type="button"
                    className={`word-tile scannable size-${buttonSize}`}
                    onClick={() => handleAddToken(word, group)}
                    data-scan-label={label}
                  >
                    <SymbolIcon icon={word.icon} size={iconSize} color={group.color} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
