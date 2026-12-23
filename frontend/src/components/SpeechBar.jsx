import React from 'react';
import { Volume2, Pause, Play, RotateCcw, Trash2, Maximize2, Square } from 'lucide-react';
import { SymbolIcon } from './SymbolIcon';
import { getText } from '../data/translations';

export function SpeechBar({
  message,
  activeIcon,
  activeImageUrl,
  isSpeaking,
  isPaused,
  isEmergencyMessage,
  language,
  notice,
  onSpeak,
  onPauseToggle,
  onStop,
  onClear,
  onShowBig,
}) {
  const hasMessage = Boolean((message || '').trim());

  return (
    <section
      className={`speech-bar ${isSpeaking ? 'is-speaking' : ''} ${isEmergencyMessage ? 'is-emergency' : ''}`}
      aria-live="polite"
      aria-label="Current spoken message"
    >
      <div className="speech-bar-display">
        {hasMessage ? (
          <div className="speech-message-row">
            {(activeImageUrl || activeIcon) && (
              <div className="speech-bar-symbol">
                <SymbolIcon icon={activeIcon || 'message'} imageUrl={activeImageUrl} size={42} />
              </div>
            )}
            <p className="speech-text">{message}</p>
          </div>
        ) : (
          <p className="speech-placeholder">{getText(language, 'tapPrompt')}</p>
        )}
        {notice && <p className="speech-notice">{notice}</p>}
      </div>

      <div className="speech-bar-controls">
        {isSpeaking ? (
          <>
            <button
              type="button"
              className="sb-btn sb-btn-secondary"
              onClick={onPauseToggle}
              aria-label={isPaused ? getText(language, 'resume') : getText(language, 'pause')}
            >
              {isPaused ? <Play size={20} /> : <Pause size={20} />}
              <span>{isPaused ? getText(language, 'resume') : getText(language, 'pause')}</span>
            </button>
            <button
              type="button"
              className="sb-btn sb-btn-danger"
              onClick={onStop}
              aria-label="Stop speaking"
            >
              <Square size={18} />
              <span>Stop</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            className="sb-btn sb-btn-primary"
            onClick={onSpeak}
            disabled={!hasMessage}
          >
            <Volume2 size={22} />
            <span>{getText(language, 'speak')}</span>
          </button>
        )}

        <button
          type="button"
          className="sb-btn sb-btn-ghost"
          onClick={onSpeak}
          disabled={!hasMessage}
          title={getText(language, 'repeat')}
          aria-label={getText(language, 'repeat')}
        >
          <RotateCcw size={19} />
        </button>

        <button
          type="button"
          className="sb-btn sb-btn-ghost"
          onClick={onShowBig}
          disabled={!hasMessage}
          title={getText(language, 'showBig')}
          aria-label={getText(language, 'showBig')}
        >
          <Maximize2 size={19} />
        </button>

        <button
          type="button"
          className="sb-btn sb-btn-ghost"
          onClick={onClear}
          disabled={!hasMessage}
          title={getText(language, 'clear')}
          aria-label={getText(language, 'clear')}
        >
          <Trash2 size={19} />
        </button>
      </div>
    </section>
  );
}
